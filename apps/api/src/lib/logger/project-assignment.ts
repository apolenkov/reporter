import type { Prisma } from "@prisma/client";
import { type AdminProject, type AdminProjectSaveInput, nextUpdatedAt } from "@weeklyreport/shared";

import { lockStatusGraph } from "../saml-env-keys/status-graph-lock.js";
import { lockAndValidateProjectOwnership } from "../saml-env-keys/user-activity-assignment.js";
import { editableReportLifecycleWhere, lockCurrentEditableReport } from "./report-lifecycle.js";

interface ProjectRow {
  readonly id: string;
  readonly name: string;
  readonly archived: boolean;
  readonly expectedUpdatedAt?: Date | undefined;
}

/** Upserts a project and reconciles only its live editable section statuses. */
export async function reconcileProjectAssignment(
  tx: Prisma.TransactionClient,
  project: AdminProjectSaveInput,
): Promise<boolean> {
  if (project.keepLeads) return writeProjectRow(tx, project);
  await lockStatusGraph(tx);
  const previousLeadId = await lockAndValidateProjectOwnership(tx, {
    projectId: project.id,
    desiredLeadId: project.leadId,
  });
  return reconcileProjectAssignmentRows(tx, project, {
    previous: previousLeadId ? [previousLeadId] : [],
    next: [project.leadId],
  });
}

/**
 * Applies a snapshot's already-validated final assignment graph. Snapshot
 * restore validates all users, heads and project assignments together;
 * checking each row against the transient graph would reject valid swaps.
 */
export async function reconcileRestoredProjectAssignment(
  tx: Prisma.TransactionClient,
  project: AdminProject,
  previous: readonly string[],
): Promise<void> {
  const next = "leadIds" in project ? project.leadIds : [project.leadId];
  await reconcileProjectAssignmentRows(tx, project, { previous, next });
}

// False means expectedUpdatedAt was stale and no row was written.
async function writeProjectRow(
  tx: Prisma.TransactionClient,
  project: ProjectRow,
): Promise<boolean> {
  const { id, name, archived, expectedUpdatedAt } = project;
  // Admin snapshots also carry the denormalized `leadName` display field.
  // It is not a Project column and must never cross the Prisma write boundary.
  const columns = { name, archived };
  if (!expectedUpdatedAt) {
    await tx.project.upsert({ where: { id }, create: { id, ...columns }, update: columns });
    return true;
  }
  // One conditional UPDATE: a stale expectedUpdatedAt matches zero rows, so
  // the caller aborts the transaction before any status reconciliation.
  const { count } = await tx.project.updateMany({
    where: { id, updatedAt: expectedUpdatedAt },
    data: { ...columns, updatedAt: nextUpdatedAt(expectedUpdatedAt) },
  });
  return count !== 0;
}

interface LeadChange {
  readonly previous: readonly string[];
  readonly next: readonly string[];
}

async function syncLeads(
  tx: Prisma.TransactionClient,
  projectId: string,
  { previous, next }: LeadChange,
): Promise<void> {
  // Retain createdAt for assignments present on both sides of the restore.
  for (const leadId of previous.filter((id) => !next.includes(id))) {
    await tx.projectLead.delete({ where: { projectId_leadId: { projectId, leadId } } });
  }
  for (const leadId of next.filter((id) => !previous.includes(id))) {
    await tx.projectLead.create({ data: { projectId, leadId } });
  }
}

async function reconcileProjectAssignmentRows(
  tx: Prisma.TransactionClient,
  project: ProjectRow,
  change: LeadChange,
): Promise<boolean> {
  const editableReports = await lockAllEditableReports(tx);
  if (!(await writeProjectRow(tx, project))) return false;
  await syncLeads(tx, project.id, change);
  if (editableReports.length === 0) return true;
  const { previous, next } = change;
  const leadIds = [...new Set([...previous, ...next])];
  const sections = await tx.reportSection.findMany({
    where: { reportId: { in: editableReports }, authorId: { in: leadIds }, status: "draft" },
    select: {
      id: true,
      authorId: true,
      version: true,
      projectStatuses: { where: { projectId: project.id }, select: { projectId: true } },
    },
  });
  const removed = sections.filter(
    (s) => !next.includes(s.authorId) && s.projectStatuses.length > 0,
  );
  const added = sections.filter(
    (s) => !project.archived && next.includes(s.authorId) && s.projectStatuses.length === 0,
  );
  await applyStatusChanges(tx, project.id, { removed, added });
  return true;
}

/** Only explicit leads inherit a weekly object when its last stage disappears. */
export async function restoreWeeklyProjectStatuses(
  tx: Prisma.TransactionClient,
  projectId: string,
  editableReports: string[],
): Promise<void> {
  const project = { archived: false, stageAssignments: { none: {} } };
  const drafts = await tx.reportSection.findMany({
    where: {
      reportId: { in: editableReports },
      status: "draft",
      author: { ledProjects: { some: { projectId, project } } },
      OR: [
        { projectStatuses: { none: { projectId } } },
        { stageStatuses: { some: { projectId } } },
      ],
    },
    select: {
      id: true,
      version: true,
      projectStatuses: { where: { projectId }, select: { projectId: true } },
    },
  });
  // A saved stage answer also writes a derived project light. It is not an
  // explicit weekly answer. Preserve the row's note and title when clearing it.
  const added = drafts.filter((draft) => draft.projectStatuses.length === 0);
  const cleared = drafts.filter((draft) => draft.projectStatuses.length > 0);
  await applyStatusChanges(tx, projectId, { removed: [], added, cleared });
}

interface Draft {
  readonly id: string;
  readonly version: number;
}

async function applyStatusChanges(
  tx: Prisma.TransactionClient,
  projectId: string,
  { removed, added, cleared = [] }: { removed: Draft[]; added: Draft[]; cleared?: Draft[] },
): Promise<void> {
  const changed = [...removed, ...added, ...cleared];
  if (changed.length === 0) return;

  // A concurrent submit or save invalidates the whole assignment transaction.
  const { count } = await tx.reportSection.updateMany({
    where: { status: "draft", OR: changed.map(({ id, version }) => ({ id, version })) },
    data: { version: { increment: 1 } },
  });
  if (count !== changed.length)
    throw new Error("Report section changed during project assignment.");
  if (cleared.length > 0)
    await tx.projectStatus.updateMany({
      where: { reportSectionId: { in: cleared.map((s) => s.id) }, projectId },
      data: { status: null },
    });
  if (removed.length > 0)
    await tx.projectStatus.deleteMany({
      where: { reportSectionId: { in: removed.map((s) => s.id) }, projectId },
    });
  if (added.length > 0)
    await tx.projectStatus.createMany({
      data: added.map(({ id }) => ({ reportSectionId: id, projectId })),
    });
}

/** Locks every editable Report row in stable id order; callers hold the graph lock first. */
export async function lockAllEditableReports(tx: Prisma.TransactionClient): Promise<string[]> {
  const candidates = await tx.report.findMany({
    where: editableReportLifecycleWhere(),
    select: { id: true },
    orderBy: { id: "asc" },
  });
  const editableReports: string[] = [];
  for (const { id } of candidates) {
    const gate = await lockCurrentEditableReport(tx, { reportId: id });
    if (gate.kind === "editable") editableReports.push(gate.reportId);
  }
  return editableReports;
}

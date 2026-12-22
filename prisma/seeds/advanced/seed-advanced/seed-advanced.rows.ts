// Upsert shapes shared by the active, published, and archive generations.
// Sections and project statuses use natural keys; items use their id as key.

import type {
  ItemType,
  ItemWorkflowStatus,
  PrismaClient,
  ReportSectionStatus,
  TrafficLightStatus,
} from "@prisma/client";

import { mondayOfWeekUTC } from "../../support/seed-periods/utc-period-dates.js";

export interface SectionRow {
  readonly id: string;
  readonly reportId: string;
  readonly authorId: string;
  readonly status: ReportSectionStatus;
  readonly submittedAt: Date | null;
}

export interface ProjectStatusRow {
  readonly id: string;
  readonly reportSectionId: string;
  readonly projectId: string;
  readonly status: TrafficLightStatus;
}

export interface ItemRow {
  readonly id: string;
  readonly stableId: string;
  readonly reportSectionId: string;
  readonly projectId: string;
  readonly type: ItemType;
  readonly text: string;
  readonly tag: string;
  readonly workflowStatus: ItemWorkflowStatus;
  readonly pausedReason?: string | null;
  readonly stageNames: string[];
}

interface ItemUpsertClient {
  readonly item: Pick<PrismaClient["item"], "upsert">;
}

// The database would stamp a submitted week as created now, after it was sent.
function creationBefore(submittedAt: Date | null): { createdAt?: Date } {
  return submittedAt ? { createdAt: mondayOfWeekUTC(submittedAt) } : {};
}

export async function upsertSection(prisma: PrismaClient, row: SectionRow): Promise<void> {
  const creation = creationBefore(row.submittedAt);
  await prisma.reportSection.upsert({
    where: {
      reportId_authorId: { reportId: row.reportId, authorId: row.authorId },
    },
    update: { id: row.id, status: row.status, submittedAt: row.submittedAt, ...creation },
    create: { ...row, ...creation },
  });
}

export async function upsertProjectStatus(
  prisma: PrismaClient,
  row: ProjectStatusRow,
): Promise<void> {
  await prisma.projectStatus.upsert({
    where: {
      reportSectionId_projectId: {
        reportSectionId: row.reportSectionId,
        projectId: row.projectId,
      },
    },
    update: { id: row.id, status: row.status },
    create: row,
  });
}

export async function upsertItem(
  prisma: ItemUpsertClient,
  { id, ...fields }: ItemRow,
): Promise<void> {
  const data = { ...fields, pausedReason: fields.pausedReason ?? null };
  await prisma.item.upsert({
    where: { id },
    update: data,
    create: { id, ...data },
  });
}

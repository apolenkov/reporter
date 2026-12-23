import { deriveProductStatus, type ReportSectionReadModel } from "@weeklyreport/shared";

import {
  ACTIVITY_FIELDS,
  activityId,
  DECISION_FIELDS,
  type FieldGroups,
  ITEM_FIELDS,
  pickFields,
  recordId,
  RISK_FIELDS,
  type RowChange,
  sameValue,
  type SectionProduct,
  type UnsavedEdit,
} from "./unsaved-edit";

type Section = ReportSectionReadModel;
type ProductEdit = Extract<UnsavedEdit, { kind: "product" }>;

const byId = <T>(rows: readonly T[], id: string, idOf: (row: T) => string): T | undefined =>
  rows.find((row) => idOf(row) === id);

function missingGroups<T>(row: T, change: RowChange<T>, groups: FieldGroups<T>): FieldGroups<T> {
  return groups.filter((group) =>
    group.some(
      (field) =>
        Object.hasOwn(change.fields, field) && !sameValue(row[field], change.fields[field]),
    ),
  );
}

// A create whose answer was lost is stored under an id of the server.
function isStoredElsewhere<T>(
  rows: readonly T[],
  change: RowChange<T>,
  groups: FieldGroups<T>,
): boolean {
  return (
    change.kind === "created" &&
    rows.some((candidate) => missingGroups(candidate, change, groups).length === 0)
  );
}

function narrowChange<T>(row: T, change: RowChange<T>, groups: FieldGroups<T>) {
  const missing = missingGroups(row, change, groups);
  if (missing.length === 0) return null;
  const fields = pickFields(change.local, missing);
  return Object.keys(fields).length === Object.keys(change.fields).length
    ? change
    : { ...change, fields };
}

interface RowReader<T> {
  readonly groups: FieldGroups<T>;
  readonly idOf: (row: T) => string;
}

function remainingChange<T>(
  rows: readonly T[],
  change: RowChange<T>,
  { groups, idOf }: RowReader<T>,
): RowChange<T> | null {
  const row = byId(rows, idOf(change.local), idOf);
  if (change.kind === "deleted") return row ? change : null;
  if (row) return narrowChange(row, change, groups);
  return isStoredElsewhere(rows, change, groups) ? null : change;
}

function remainingStages(section: Section, edit: ProductEdit): UnsavedEdit | null {
  const owned =
    byId(section.projects, edit.product.projectId, (row) => row.projectId)?.ownedStages ?? [];
  const stages = edit.stages.filter(
    (stage) => !sameValue(byId(owned, stage.stageId, (row) => row.stageId)?.status, stage.status),
  );
  if (stages.length === 0) return null;
  return stages.length === edit.stages.length ? edit : { ...edit, stages };
}

function withChange<E extends { readonly change: unknown }>(
  edit: E,
  change: E["change"] | null,
): E | null {
  if (change === edit.change) return edit;
  return change === null ? null : { ...edit, change };
}

/** The part of the edit `section` does not carry; the same object if nothing is there yet. */
export function remainingEdit(section: Section, edit: UnsavedEdit): UnsavedEdit | null {
  switch (edit.kind) {
    case "product":
      return remainingStages(section, edit);
    case "item": {
      const reader = { groups: ITEM_FIELDS, idOf: recordId };
      return withChange(edit, remainingChange(section.items, edit.change, reader));
    }
    case "risk": {
      const reader = { groups: RISK_FIELDS, idOf: recordId };
      return withChange(edit, remainingChange(section.risks, edit.change, reader));
    }
    case "decision": {
      const reader = { groups: DECISION_FIELDS, idOf: recordId };
      return withChange(edit, remainingChange(section.decisions, edit.change, reader));
    }
    case "activity": {
      const reader = { groups: ACTIVITY_FIELDS, idOf: activityId };
      return withChange(edit, remainingChange(section.activities, edit.change, reader));
    }
  }
}

type RecordEdit = Exclude<UnsavedEdit, { kind: "product" | "activity" }>;

function recordRows(section: Section, edit: RecordEdit) {
  if (edit.kind === "item") return section.items;
  return edit.kind === "risk" ? section.risks : section.decisions;
}

/** Whether another tab deleted the record this edit belongs to. */
export function isRecordMissing(section: Section, edit: UnsavedEdit): boolean {
  if (edit.kind === "product" || edit.kind === "activity") return false;
  if (edit.change.kind !== "changed") return false;
  const id = recordId(edit.change.local);
  return !recordRows(section, edit).some((row) => recordId(row) === id);
}

function parentExists(section: Section, edit: RecordEdit): boolean {
  const row = edit.change.local;
  if (row.activityId)
    return section.activities.some((activity) => activity.activityId === row.activityId);
  const product =
    edit.kind === "decision" ? edit.change.local.productId : edit.change.local.projectId;
  return section.projects.some((project) => project.projectId === product);
}

// A record under a product or activity taken from the author would be refused.
function parentAvailable(section: Section, edit: RecordEdit): boolean {
  if (edit.change.kind === "deleted") return true;
  const parentField = edit.kind === "decision" ? "productId" : "projectId";
  const keepsParent =
    !Object.hasOwn(edit.change.fields, parentField) && !isRecordMissing(section, edit);
  return keepsParent || parentExists(section, edit);
}

/** Whether the current section still has a place for the edit. */
export function canRestoreEdit(section: Section, edit: UnsavedEdit): boolean {
  if (section.status !== "draft") return false;
  if (edit.kind === "product") {
    const owned = byId(section.projects, edit.product.projectId, (row) => row.projectId);
    return edit.stages.every((stage) =>
      owned?.ownedStages.some((row) => row.stageId === stage.stageId),
    );
  }
  if (edit.kind === "activity")
    return byId(section.activities, edit.change.local.activityId, activityId) !== undefined;
  return parentAvailable(section, edit);
}

function restoreRow<T>(
  rows: readonly T[],
  change: RowChange<T>,
  idOf: (row: T) => string,
): readonly T[] {
  const id = idOf(change.local);
  if (change.kind === "deleted") return rows.filter((row) => idOf(row) !== id);
  return byId(rows, id, idOf)
    ? rows.map((row) => (idOf(row) === id ? { ...row, ...change.fields } : row))
    : [...rows, change.local];
}

function restoreStages(section: Section, edit: ProductEdit): Section {
  const statuses = new Map(edit.stages.map((stage) => [stage.stageId, stage.status]));
  const restore = (product: SectionProduct): SectionProduct => {
    if (product.projectId !== edit.product.projectId) return product;
    const ownedStages = product.ownedStages.map((stage) =>
      statuses.has(stage.stageId) ? { ...stage, status: statuses.get(stage.stageId) } : stage,
    );
    const { status } = deriveProductStatus({ ...product, ownedStages }, section.risks);
    return { ...product, ownedStages, trafficLight: status };
  };
  return { ...section, projects: section.projects.map(restore) };
}

/** Puts only the author's changed fields over the current section. */
export function restoreEdit(section: Section, edit: UnsavedEdit): Section {
  if (!canRestoreEdit(section, edit)) return section;
  switch (edit.kind) {
    case "product":
      return restoreStages(section, edit);
    case "item":
      return { ...section, items: restoreRow(section.items, edit.change, recordId) };
    case "risk":
      return { ...section, risks: restoreRow(section.risks, edit.change, recordId) };
    case "decision":
      return { ...section, decisions: restoreRow(section.decisions, edit.change, recordId) };
    case "activity":
      return { ...section, activities: restoreRow(section.activities, edit.change, activityId) };
  }
}

import { hasVisibleText, type ReportSectionReadModel } from "@weeklyreport/shared";

type Section = ReportSectionReadModel;
type SectionItem = Section["items"][number];
type SectionRisk = Section["risks"][number];
type SectionDecision = Section["decisions"][number];
type SectionActivityRow = Section["activities"][number];
export type SectionProduct = Section["projects"][number];

export interface RowChange<T> {
  // The author's version of the row, or the row the author deleted.
  readonly local: T;
  // Only what the author changed; everything else belongs to the newer version.
  readonly fields: Partial<T>;
  readonly kind: "created" | "changed" | "deleted";
}

/** One record whose local changes a newer server section replaced. */
export type UnsavedEdit = { readonly key: string } & (
  | { readonly kind: "item"; readonly change: RowChange<SectionItem> }
  | { readonly kind: "risk"; readonly change: RowChange<SectionRisk> }
  | { readonly kind: "decision"; readonly change: RowChange<SectionDecision> }
  | { readonly kind: "activity"; readonly change: RowChange<SectionActivityRow> }
  // A product's own status follows its stages, so only the stages are edits.
  | {
      readonly kind: "product";
      readonly product: SectionProduct;
      readonly stages: SectionProduct["ownedStages"];
    }
);

// Fields of one group describe a single choice and travel together: a parent
// without its stages, or a status without its reason, would be a new choice.
export type FieldGroups<T> = readonly (readonly (keyof T)[])[];

export const ITEM_FIELDS: FieldGroups<SectionItem> = [
  ["text"],
  ["type"],
  ["projectId", "activityId", "stageNames"],
  ["workflowStatus", "pausedReason", "carriedOver"],
  ["nextStepText"],
  ["priorityRank"],
];
export const RISK_FIELDS: FieldGroups<SectionRisk> = [
  ["risk"],
  ["impact"],
  ["mitigation"],
  ["severity"],
  ["projectId", "activityId", "stageNames"],
];
export const DECISION_FIELDS: FieldGroups<SectionDecision> = [
  ["text"],
  ["impact"],
  ["deadline"],
  ["resolvedAt"],
  ["productId", "activityId", "stageNames"],
];
export const ACTIVITY_FIELDS: FieldGroups<SectionActivityRow> = [
  ["status"],
  ["titleOverride"],
  ["note"],
];

export const recordId = (row: {
  readonly stableId?: string | undefined;
  readonly id?: string | undefined;
}): string => row.stableId ?? row.id ?? "";
export const activityId = (row: SectionActivityRow): string => row.activityId;

// Blank text means the same as a missing one, and the order of stages is not a
// choice, so neither makes an edit.
function comparable(value: unknown): unknown {
  if (Array.isArray(value))
    return value.map(String).sort((left, right) => left.localeCompare(right));
  const text = typeof value === "string" ? value.trim() : value;
  return text === "" || text === undefined ? null : text;
}

export function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(comparable(left)) === JSON.stringify(comparable(right));
}

export function pickFields<T>(row: T, groups: FieldGroups<T>): Partial<T> {
  const picked: Partial<T> = {};
  for (const field of groups.flat()) picked[field] = row[field];
  return picked;
}

interface RowRules<T> {
  readonly groups: FieldGroups<T>;
  readonly idOf: (row: T) => string;
  // A new row counts once its author typed something into it.
  readonly typedText: readonly (keyof T)[];
}

type IdentifiedChange<T> = RowChange<T> & { readonly id: string };

function hasTypedText<T>(row: T, typedText: readonly (keyof T)[]): boolean {
  return typedText.some((field) => {
    const value = row[field];
    return typeof value === "string" && hasVisibleText(value);
  });
}

function localRowChanges<T>(
  row: T,
  saved: T | undefined,
  { groups, idOf, typedText }: RowRules<T>,
): readonly IdentifiedChange<T>[] {
  const id = idOf(row);
  if (!saved)
    return hasTypedText(row, typedText)
      ? [{ id, local: row, fields: pickFields(row, groups), kind: "created" as const }]
      : [];
  const changed = groups.filter((group) =>
    group.some((field) => !sameValue(row[field], saved[field])),
  );
  return changed.length > 0
    ? [{ id, local: row, fields: pickFields(row, changed), kind: "changed" as const }]
    : [];
}

function changedRows<T>(
  base: readonly T[],
  local: readonly T[],
  rules: RowRules<T>,
): readonly IdentifiedChange<T>[] {
  const { idOf } = rules;
  const baseById = new Map(base.map((row) => [idOf(row), row]));
  const localIds = new Set(local.map(idOf));
  return [
    ...local.flatMap((row) => localRowChanges(row, baseById.get(idOf(row)), rules)),
    ...base
      .filter((row) => !localIds.has(idOf(row)))
      .map((row) => ({ id: idOf(row), local: row, fields: {}, kind: "deleted" as const })),
  ];
}

function changedProducts(base: Section, local: Section): UnsavedEdit[] {
  const savedStatuses = new Map(
    base.projects.flatMap((product) =>
      product.ownedStages.map((stage) => [`${product.projectId}:${stage.stageId}`, stage.status]),
    ),
  );
  return local.projects.flatMap((product): UnsavedEdit[] => {
    const stages = product.ownedStages.filter(
      (stage) =>
        !sameValue(stage.status, savedStatuses.get(`${product.projectId}:${stage.stageId}`)),
    );
    return stages.length > 0
      ? [{ key: `product:${product.projectId}`, kind: "product", product, stages }]
      : [];
  });
}

/** What the author changed in `local` since `base`, one entry per record. */
export function editsSince(base: Section, local: Section): readonly UnsavedEdit[] {
  if (base.reportSectionId !== local.reportSectionId) return [];
  return [
    ...changedProducts(base, local),
    // The assigned activities come from the server; an author cannot delete one.
    ...changedRows(base.activities, local.activities, {
      groups: ACTIVITY_FIELDS,
      idOf: activityId,
      typedText: [],
    })
      .filter((change) => change.kind === "changed")
      .map((change): UnsavedEdit => ({ key: `activity:${change.id}`, kind: "activity", change })),
    ...changedRows(base.items, local.items, {
      groups: ITEM_FIELDS,
      idOf: recordId,
      typedText: ["text", "nextStepText", "pausedReason"],
    }).map((change): UnsavedEdit => ({ key: `item:${change.id}`, kind: "item", change })),
    ...changedRows(base.risks, local.risks, {
      groups: RISK_FIELDS,
      idOf: recordId,
      typedText: ["risk", "impact", "mitigation"],
    }).map((change): UnsavedEdit => ({ key: `risk:${change.id}`, kind: "risk", change })),
    ...changedRows(base.decisions, local.decisions, {
      groups: DECISION_FIELDS,
      idOf: recordId,
      typedText: ["text", "impact"],
    }).map((change): UnsavedEdit => ({ key: `decision:${change.id}`, kind: "decision", change })),
  ];
}

function mergeChange<T>(listed: RowChange<T>, added: RowChange<T>): RowChange<T> {
  if (listed.kind === "deleted" || added.kind !== "changed") return added;
  const fields = { ...listed.fields, ...added.fields };
  return { local: { ...added.local, ...fields }, fields, kind: listed.kind };
}

function mergeEntryEdit(listed: UnsavedEdit, added: UnsavedEdit): UnsavedEdit | null {
  if (listed.kind === "item" && added.kind === "item")
    return { ...added, change: mergeChange(listed.change, added.change) };
  if (listed.kind === "risk" && added.kind === "risk")
    return { ...added, change: mergeChange(listed.change, added.change) };
  return null;
}

function mergeContextEdit(listed: UnsavedEdit, added: UnsavedEdit): UnsavedEdit | null {
  if (listed.kind === "decision" && added.kind === "decision")
    return { ...added, change: mergeChange(listed.change, added.change) };
  if (listed.kind === "activity" && added.kind === "activity")
    return { ...added, change: mergeChange(listed.change, added.change) };
  return null;
}

function mergeStageEdit(listed: UnsavedEdit, added: UnsavedEdit): UnsavedEdit | null {
  if (listed.kind !== "product" || added.kind !== "product") return null;
  const changedAgain = new Set(added.stages.map((stage) => stage.stageId));
  return {
    ...added,
    stages: [...listed.stages.filter((stage) => !changedAgain.has(stage.stageId)), ...added.stages],
  };
}

function mergeEdit(listed: UnsavedEdit, added: UnsavedEdit): UnsavedEdit {
  return (
    mergeEntryEdit(listed, added) ??
    mergeContextEdit(listed, added) ??
    mergeStageEdit(listed, added) ??
    added
  );
}

/** Adds edits of a later conflict; for the same field the later value stays. */
export function mergeEdits(
  listed: readonly UnsavedEdit[],
  added: readonly UnsavedEdit[],
): readonly UnsavedEdit[] {
  const addedByKey = new Map(added.map((edit) => [edit.key, edit]));
  const listedKeys = new Set(listed.map((edit) => edit.key));
  return [
    ...listed.map((edit) => {
      const again = addedByKey.get(edit.key);
      return again ? mergeEdit(edit, again) : edit;
    }),
    ...added.filter((edit) => !listedKeys.has(edit.key)),
  ];
}

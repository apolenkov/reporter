import { safeText } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  type KanbanItem,
  ownedStagesForProject,
  type StatusOverviewCreateTarget,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

export function carryStepBadge(
  t: ReturnType<typeof createTranslatorFor<"guided">>,
  openCarryCount: number,
  carriedCount: number,
): string {
  if (openCarryCount > 0) return t("stepper.step1.open", { count: openCarryCount });
  if (carriedCount > 0) return t("stepper.step1.carried", { count: carriedCount });
  return t("stepper.step1.allHandled");
}

function firstOwnedStage(
  owned: readonly string[],
  allowFallback: boolean,
): readonly string[] | null {
  const first = allowFallback ? owned.at(0) : undefined;
  return first ? [first] : null;
}

interface KanbanItemInput {
  readonly unitKind: "product" | "activity";
  readonly unitId: string;
  readonly text: string;
  readonly preferredStages: readonly string[];
  readonly allowStageFallback: boolean;
  readonly status: KanbanItem["status"];
  readonly stableId: string;
  readonly priorityRank?: number | null | undefined;
  readonly pausedReason?: string | null | undefined;
}

function resolveStagesForProduct(
  editor: ReadyEditor,
  input: KanbanItemInput,
): readonly string[] | null {
  const preferred = input.preferredStages;
  const owned = ownedStagesForProject(editor.draft.section, input.unitId);
  if (owned.length === 0) return null;
  if (preferred.length === 0) return firstOwnedStage(owned, input.allowStageFallback);
  return preferred.every((stage) => owned.includes(stage)) ? [...preferred] : null;
}

function productPlacement(editor: ReadyEditor, input: KanbanItemInput) {
  const product = editor.view.viewModel.products.find((entry) => entry.id === input.unitId);
  const stageNames = resolveStagesForProduct(editor, input);
  if (!product || !stageNames) return null;
  return {
    parent: { kind: "product" as const, id: product.id },
    productId: product.id,
    productName: product.name,
    activityId: null,
    stageNames,
  };
}

function activityPlacement(editor: ReadyEditor, input: KanbanItemInput) {
  const activity = editor.view.viewModel.activityOptions.find((entry) => entry.id === input.unitId);
  if (!activity) return null;
  return {
    parent: { kind: "activity" as const, id: activity.id },
    productId: null,
    productName: activity.name,
    activityId: activity.id,
    activityName: activity.name,
    stageNames: [],
  };
}

export function buildKanbanItemForUnit(
  editor: ReadyEditor,
  input: KanbanItemInput,
): KanbanItem | null {
  const author = editor.view.viewModel.currentUser.name;
  const id = crypto.randomUUID();
  const placement =
    input.unitKind === "product"
      ? productPlacement(editor, input)
      : activityPlacement(editor, input);
  if (!placement) return null;
  return {
    id,
    stableId: input.stableId,
    ...placement,
    status: input.status,
    text: input.text,
    author,
    ...(input.priorityRank != null ? { priorityRank: input.priorityRank } : {}),
    pausedReason: input.status === "paused" ? (input.pausedReason ?? null) : null,
    nextStepText: null,
  };
}

function validatePastedLines(
  lines: readonly string[],
  t: ReturnType<typeof createTranslatorFor<"leadPeriod">>,
): {
  readonly validLines: readonly string[];
  readonly error: string | null;
} {
  const nonEmpty = lines.map((line) => line.trim()).filter((line) => line.length > 0);
  if (nonEmpty.length === 0) {
    return { validLines: [], error: t("guided.emptyClipboard") };
  }
  const invalid = nonEmpty.find((line) => !safeText().safeParse(line).success);
  if (invalid !== undefined) {
    const parsed = safeText().safeParse(invalid);
    const error = parsed.success
      ? t("guided.invalidLines")
      : (parsed.error.issues[0]?.message ?? t("guided.invalidLines"));
    return { validLines: [], error };
  }
  return { validLines: nonEmpty, error: null };
}

function createPastedItems(
  editor: ReadyEditor,
  target: StatusOverviewCreateTarget,
  texts: readonly string[],
): readonly KanbanItem[] {
  const preferredStages = target.stageName ? [target.stageName] : [];
  const status: KanbanItem["status"] = target.source === "next" ? "planned" : "in-progress";
  const stableIds = texts
    .map(() => crypto.randomUUID())
    .toSorted((left, right) => (left < right ? -1 : Number(left > right)));
  return texts
    .map((text, index) =>
      buildKanbanItemForUnit(editor, {
        unitKind: target.unitKind,
        unitId: target.unitId,
        text,
        preferredStages,
        allowStageFallback: true,
        status,
        stableId: stableIds[index] ?? crypto.randomUUID(),
      }),
    )
    .filter((entry): entry is KanbanItem => entry !== null);
}

interface PastedWeekItems {
  readonly nextItems: readonly KanbanItem[];
  readonly addedStableIds: readonly string[];
  readonly addedCount: number;
  readonly error: string | null;
}

function refusedPaste(error: string): PastedWeekItems {
  return { nextItems: [], addedStableIds: [], addedCount: 0, error };
}

export function buildPastedWeekItems(
  editor: ReadyEditor,
  target: StatusOverviewCreateTarget,
  { lines, locale = "en" }: { readonly lines: readonly string[]; readonly locale?: AppLocale },
): PastedWeekItems {
  const t = createTranslatorFor(locale, "leadPeriod");
  const validated = validatePastedLines(lines, t);
  if (validated.error) return refusedPaste(validated.error);

  const existing =
    target.source === "current"
      ? editor.view.viewModel.ownCurrentWeekItems
      : editor.view.viewModel.ownNextWeekItems;
  const created = createPastedItems(editor, target, validated.validLines);
  if (created.length !== validated.validLines.length)
    return refusedPaste(t("guided.noEditableStage"));

  return {
    nextItems: [...existing, ...created],
    addedStableIds: created
      .map((entry) => entry.stableId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
    addedCount: created.length,
    error: null,
  };
}

export function existingStableIds(model: StatusOverviewModel): ReadonlySet<string> {
  const ids = model.units.flatMap((unit) => [
    ...unit.columns.currentWeek.items.map((item) => item.stableId),
    ...unit.columns.nextWeek.items.map((item) => item.stableId),
  ]);
  return new Set(ids.filter((id): id is string => id !== null));
}

export function sectionStableIds(
  items: readonly { readonly stableId?: string | null | undefined }[],
): ReadonlySet<string> {
  return new Set(items.flatMap((item) => (item.stableId ? [item.stableId] : [])));
}

export function deduplicateByStableId<T extends { readonly stableId: string }>(
  candidates: readonly T[],
): readonly T[] {
  const seen = new Set<string>();
  return candidates.filter((entry) => {
    if (seen.has(entry.stableId)) return false;
    seen.add(entry.stableId);
    return true;
  });
}

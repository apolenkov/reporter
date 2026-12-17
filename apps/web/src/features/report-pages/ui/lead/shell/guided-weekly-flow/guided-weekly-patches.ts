import { safeText } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  type KanbanItem,
  ownedStagesForProject,
  type StatusOverviewCreateTarget,
} from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { CarryCandidate } from "./guided-weekly-model";

function compareLexAsc(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}

function resolveStagesForProduct(
  editor: ReadyEditor,
  productId: string,
  preferred: readonly string[],
  allowFallback: boolean,
): readonly string[] | null {
  const owned = ownedStagesForProject(editor.draft.section, productId);
  if (owned.length === 0) return null;
  if (preferred.length > 0) {
    return preferred.every((stage) => owned.includes(stage)) ? [...preferred] : null;
  }
  if (!allowFallback) return null;
  const firstOwned = owned.at(0);
  return firstOwned ? [firstOwned] : null;
}

function buildKanbanItemForUnit(
  editor: ReadyEditor,
  input: {
    readonly unitKind: "product" | "activity";
    readonly unitId: string;
    readonly text: string;
    readonly preferredStages: readonly string[];
    readonly allowStageFallback: boolean;
    readonly status: KanbanItem["status"];
    readonly stableId?: string | undefined;
    readonly priorityRank?: number | null | undefined;
    readonly pausedReason?: string | null | undefined;
  },
): KanbanItem | null {
  const author = editor.view.viewModel.currentUser.name;
  const id = crypto.randomUUID();
  const stableId = input.stableId ?? crypto.randomUUID();
  if (input.unitKind === "product") {
    const product = editor.view.viewModel.products.find((entry) => entry.id === input.unitId);
    const stageNames = resolveStagesForProduct(
      editor,
      input.unitId,
      input.preferredStages,
      input.allowStageFallback,
    );
    if (!product || !stageNames) return null;
    return {
      id,
      stableId,
      parent: { kind: "product", id: product.id },
      productId: product.id,
      productName: product.name,
      activityId: null,
      stageNames,
      status: input.status,
      text: input.text,
      author,
      ...(input.priorityRank != null ? { priorityRank: input.priorityRank } : {}),
      pausedReason: input.status === "paused" ? (input.pausedReason ?? null) : null,
      nextStepText: null,
    };
  }
  const activity = editor.view.viewModel.activityOptions.find((entry) => entry.id === input.unitId);
  if (!activity) return null;
  return {
    id,
    stableId,
    parent: { kind: "activity", id: activity.id },
    productId: null,
    productName: activity.name,
    activityId: activity.id,
    activityName: activity.name,
    stageNames: [],
    status: input.status,
    text: input.text,
    author,
    ...(input.priorityRank != null ? { priorityRank: input.priorityRank } : {}),
    pausedReason: input.status === "paused" ? (input.pausedReason ?? null) : null,
    nextStepText: null,
  };
}

function carryStatusFor(
  candidate: CarryCandidate,
  targetWeek: "current" | "next",
): KanbanItem["status"] {
  if (targetWeek === "next") return "planned";
  if (candidate.workflowStatus === "paused" && candidate.pausedReason?.trim()) return "paused";
  return "in-progress";
}

export function buildBatchCarryWeekItems(
  editor: ReadyEditor,
  candidates: readonly CarryCandidate[],
  targetWeek: "current" | "next",
): {
  readonly nextItems: readonly KanbanItem[];
  readonly addedCount: number;
  readonly blockedCount: number;
  readonly carriedStableIds: readonly string[];
} {
  const existing =
    targetWeek === "current"
      ? editor.view.viewModel.ownCurrentWeekItems
      : editor.view.viewModel.ownNextWeekItems;
  const existingIds = new Set(
    editor.draft.section.items
      .map((item) => item.stableId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  const eligible = candidates.filter((entry) => {
    if (!entry.batchEligible || existingIds.has(entry.stableId)) return false;
    existingIds.add(entry.stableId);
    return true;
  });
  const created = eligible
    .map((candidate) =>
      buildKanbanItemForUnit(editor, {
        unitKind: candidate.unitKind,
        unitId: candidate.unitId,
        text: candidate.text,
        preferredStages: candidate.stageNames,
        allowStageFallback: false,
        status: carryStatusFor(candidate, targetWeek),
        stableId: candidate.stableId,
        priorityRank: candidate.priorityRank,
        pausedReason: candidate.pausedReason,
      }),
    )
    .filter((entry): entry is KanbanItem => entry !== null);

  return {
    nextItems: [...existing, ...created],
    addedCount: created.length,
    blockedCount: eligible.length - created.length,
    carriedStableIds: created
      .map((entry) => entry.stableId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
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
    const message = parsed.success
      ? t("guided.invalidLines")
      : (parsed.error.issues[0]?.message ?? t("guided.invalidLines"));
    return { validLines: [], error: message };
  }
  return { validLines: nonEmpty, error: null };
}

export function buildPastedWeekItems(
  editor: ReadyEditor,
  target: StatusOverviewCreateTarget,
  lines: readonly string[],
  locale: AppLocale = "en",
): {
  readonly nextItems: readonly KanbanItem[];
  readonly addedStableIds: readonly string[];
  readonly addedCount: number;
  readonly error: string | null;
} {
  const t = createTranslatorFor(locale, "leadPeriod");
  const validated = validatePastedLines(lines, t);
  if (validated.error) {
    return { nextItems: [], addedStableIds: [], addedCount: 0, error: validated.error };
  }

  const existing =
    target.source === "current"
      ? editor.view.viewModel.ownCurrentWeekItems
      : editor.view.viewModel.ownNextWeekItems;
  const preferredStages = target.stageName ? [target.stageName] : [];
  const status: KanbanItem["status"] = target.source === "next" ? "planned" : "in-progress";
  const stableIds = validated.validLines.map(() => crypto.randomUUID()).toSorted(compareLexAsc);
  const created = validated.validLines
    .map((text, index) =>
      buildKanbanItemForUnit(editor, {
        unitKind: target.unitKind,
        unitId: target.unitId,
        text,
        preferredStages,
        allowStageFallback: true,
        status,
        stableId: stableIds[index],
      }),
    )
    .filter((entry): entry is KanbanItem => entry !== null);

  if (created.length === 0) {
    return {
      nextItems: [],
      addedStableIds: [],
      addedCount: 0,
      error: t("guided.noEditableStage"),
    };
  }

  return {
    nextItems: [...existing, ...created],
    addedStableIds: created
      .map((entry) => entry.stableId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
    addedCount: created.length,
    error: null,
  };
}

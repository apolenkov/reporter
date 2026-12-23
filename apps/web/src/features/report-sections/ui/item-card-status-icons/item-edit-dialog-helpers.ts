import {
  hasVisibleText,
  INVISIBLE_TEXT_MESSAGE,
  SAFE_TEXT_MAX_LENGTH,
  safeText,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { getPauseReasonError } from "../../../../shared/ui/forms/pause-reason-validation";
import { deriveItemAlarmFromRisks } from "../../model/alarms/item-alarm";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import { canonicalStageNames } from "../../model/stage-ownership/stage-tags";
import type {
  ItemStatus,
  KanbanItem,
  Product,
  RiskEntry,
} from "../../model/status-overview-next-step/types";
import { IN_PROGRESS_STATUS } from "../item-inline-editor/item-status-choices";

const itemDescriptionSchema = safeText();

type LeadOverviewT = ReturnType<typeof createTranslatorFor<"leadOverview">>;

function descriptionError(trimmed: string, t: LeadOverviewT): string | undefined {
  if (trimmed.length === 0) return t("ed.dr");
  const description = itemDescriptionSchema.safeParse(trimmed);
  if (description.success) return undefined;
  if (trimmed.length > SAFE_TEXT_MAX_LENGTH) {
    return t("ed.dt", { limit: SAFE_TEXT_MAX_LENGTH });
  }
  return description.error.issues[0]?.message;
}

// Stage is required only for product parents with owned stages.
export function collectItemErrors(args: {
  readonly trimmed: string;
  readonly isActivityParent: boolean;
  readonly availableStages: readonly string[];
  readonly effectiveStageNames: readonly string[];
  readonly locale?: AppLocale | undefined;
}): { text?: string; stageNames?: string } {
  const t = createTranslatorFor(args.locale ?? "en", "leadOverview");
  const stageRequired =
    !args.isActivityParent &&
    args.availableStages.length > 0 &&
    args.effectiveStageNames.length === 0;
  const textError = descriptionError(args.trimmed, t);
  return {
    ...(textError ? { text: textError } : {}),
    ...(stageRequired ? { stageNames: t("ed.ss") } : {}),
  };
}

function nextStepError(
  {
    status,
    week,
    value,
  }: { status: ItemStatus; week: "current" | "next" | undefined; value: string },
  t: LeadOverviewT,
): string | undefined {
  if (value.length === 0) return undefined;
  if (week === "next") return t("ed.nw");
  if (status === "completed") return t("ed.cn");
  // The server refuses invisible-only text; the editor refuses it too.
  if (!hasVisibleText(value)) return INVISIBLE_TEXT_MESSAGE;
  return Array.from(value).length > SAFE_TEXT_MAX_LENGTH
    ? t("ed.nt", { limit: SAFE_TEXT_MAX_LENGTH })
    : undefined;
}

// Save and status changes apply the same normalized status-dependent rules.
export function collectItemStatusErrors(args: {
  readonly status: ItemStatus;
  readonly week?: "current" | "next" | undefined;
  readonly trimmedNextStepText: string;
  readonly trimmedPausedReason: string;
  readonly locale?: AppLocale | undefined;
}): { nextStepText?: string; pausedReason?: string } {
  const locale = args.locale ?? "en";
  const t = createTranslatorFor(locale, "leadOverview");
  const pausedReasonError =
    args.status === "paused" ? getPauseReasonError(args.trimmedPausedReason, locale) : undefined;
  const { status, week, trimmedNextStepText: value } = args;
  const nextStepText = nextStepError({ status, week, value }, t);
  return {
    ...(nextStepText === undefined ? {} : { nextStepText }),
    // The server's safeText also refuses null bytes and oversized values; the
    // same helper gates the pause prompt, so both surfaces agree.
    ...(pausedReasonError ? { pausedReason: pausedReasonError } : {}),
  };
}

// Focus order: text → next step → stage → paused reason; later errors never
// jump past earlier fields.
export function firstInvalidControl(
  next: {
    text?: string | undefined;
    nextStepText?: string | undefined;
    parent?: string | undefined;
    stageNames?: string | undefined;
    pausedReason?: string | undefined;
  },
  surface: HTMLElement | null,
): HTMLElement | null {
  if (next.text) return surface?.querySelector('[name="text"], #item-text') ?? null;
  if (next.nextStepText)
    return surface?.querySelector('[name="nextStepText"], #item-next-step') ?? null;
  if (next.parent) return surface?.querySelector('[name="parent"], #item-product') ?? null;
  if (next.stageNames) {
    return (
      surface?.querySelector<HTMLElement>('fieldset input[type="checkbox"]') ??
      surface?.querySelector<HTMLElement>('fieldset[name="stageNames"]') ??
      null
    );
  }
  if (next.pausedReason)
    return surface?.querySelector('[name="pausedReason"], #item-paused-reason') ?? null;
  return null;
}

export interface CoverageArgs {
  readonly isActivityParent: boolean;
  readonly productId: string | null | undefined;
  readonly stageNames: readonly string[];
  readonly status: ItemStatus;
  readonly risks: readonly RiskEntry[] | undefined;
}

// Covering risk floors live edit for product+stage only; activity severity is isolated.
function isItemCovered(args: CoverageArgs): boolean {
  if (args.isActivityParent || !args.productId) return false;
  if (args.stageNames.length === 0) return false;
  return (
    deriveItemAlarmFromRisks(
      {
        productId: args.productId,
        stageNames: args.stageNames,
        status: args.status,
      },
      args.risks ?? [],
    ) !== null
  );
}

export type StatusSlot = "locked" | "chips";

// Locked when a covering risk owns the alarm; blockers live in Risks & Blockers only.
export function resolveStatusSlot(args: CoverageArgs): StatusSlot {
  return isItemCovered(args) ? "locked" : "chips";
}

// Resolve the explicitly selected product, or preserve the matching product
// identity carried by an existing cross-stage record.
export function resolveSaveProduct(
  products: readonly Product[],
  record: {
    readonly productId: string | null;
    readonly productName: string;
  } | null,
  parentId: string | undefined,
): { id: string; name: string } | undefined {
  return (
    (parentId ? products.find((p) => p.id === parentId) : undefined) ??
    (parentId !== undefined && record?.productId === parentId
      ? { id: record.productId, name: record.productName }
      : undefined)
  );
}

// Offer standard priority ranks and retain an existing higher rank for editing.
const MAX_ITEM_RANK = 10;

export function buildRankOptions(existingRank: number | null): number[] {
  const base = Array.from({ length: MAX_ITEM_RANK }, (_, i) => i + 1);
  return existingRank != null && existingRank > MAX_ITEM_RANK ? [...base, existingRank] : base;
}

/** The progress a new item starts with in each week. */
export function defaultCreateStatus(week: "current" | "next"): ItemStatus {
  return week === "current" ? IN_PROGRESS_STATUS : "planned";
}

function seedParentFields(seedProduct: Product | undefined) {
  return seedProduct
    ? {
        parent: { kind: "product", id: seedProduct.id } as const,
        productId: seedProduct.id,
        productName: seedProduct.name,
        activityId: null,
        stageNames: [],
      }
    : {
        parent: { kind: "unresolved" } as const,
        productId: null,
        productName: "",
        activityId: null,
        stageNames: [],
      };
}

export function resolveInitialItem(args: {
  readonly item: KanbanItem | null;
  readonly week: "current" | "next";
  readonly seedProduct: Product | undefined;
  readonly currentUserName: string | undefined;
}): KanbanItem {
  if (args.item) return args.item;
  const common = {
    id: "",
    status: defaultCreateStatus(args.week),
    text: "",
    author: args.currentUserName ?? "",
  } as const;
  return { ...common, ...seedParentFields(args.seedProduct) };
}

export function resolveItemParentName(args: {
  readonly isActivityParent: boolean;
  readonly selectedActivity: ParentActivityOption | undefined;
  readonly selectedProduct: Product | undefined;
  readonly initial: KanbanItem;
}): string {
  if (args.isActivityParent) return args.selectedActivity?.name ?? args.initial.activityName ?? "";
  return args.selectedProduct?.name ?? args.initial.productName;
}

interface ItemSaveCommonArgs {
  readonly item: KanbanItem | null;
  readonly stableId?: string | undefined;
  readonly tag?: string | undefined;
  readonly trimmed: string;
  readonly status: ItemStatus;
  readonly currentUserName: string | undefined;
  readonly priorityRank: number | null;
  readonly trimmedNextStepText: string;
  readonly trimmedPausedReason: string;
}

function buildItemSaveCommon(args: ItemSaveCommonArgs) {
  return {
    id: args.item?.id ?? crypto.randomUUID(),
    stableId: args.item?.stableId ?? args.stableId,
    tag: args.item?.tag ?? args.tag,
    text: args.trimmed,
    status: args.status,
    author: args.item?.author ?? args.currentUserName ?? "",
    priorityRank: args.priorityRank ?? null,
    nextStepText: args.trimmedNextStepText.length === 0 ? null : args.trimmedNextStepText,
    pausedReason: args.status === "paused" ? args.trimmedPausedReason : null,
  };
}

export function buildActivityItemSave(
  args: ItemSaveCommonArgs & {
    readonly selectedActivity: ParentActivityOption | undefined;
    readonly initial: KanbanItem;
    readonly activityId: string;
  },
): KanbanItem {
  const activityName = args.selectedActivity?.name ?? args.initial.activityName ?? "";
  return {
    ...buildItemSaveCommon(args),
    parent: { kind: "activity", id: args.activityId },
    productId: null,
    productName: activityName,
    activityId: args.activityId,
    activityName,
    stageNames: [],
  };
}

export function buildProductItemSave(
  args: ItemSaveCommonArgs & {
    readonly product: { id: string; name: string };
    readonly effectiveStageNames: readonly string[];
  },
): KanbanItem {
  return {
    ...buildItemSaveCommon(args),
    parent: { kind: "product", id: args.product.id },
    productId: args.product.id,
    productName: args.product.name,
    activityId: null,
    stageNames: canonicalStageNames(args.effectiveStageNames),
  };
}

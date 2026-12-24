import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { activityDisplayTitle } from "../../../../shared/lib/activity/activity-display";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import type {
  DecisionEntry,
  KanbanItem,
  LeadDecisionEntry,
  LeadKanbanItem,
  LeadRiskEntry,
  MappedLeadForm,
  Product,
  RiskEntry,
} from "../../../report-sections";
import type { GridRowEditableRef } from "./slide-grid-rows";

export type SlideInlineEditRecord =
  | {
      readonly kind: "item";
      readonly ref: GridRowEditableRef;
      readonly item: KanbanItem;
      readonly week: "current" | "next";
      readonly deleteTitle: string;
      readonly deletePreview: string;
      readonly deleteSubtitle?: string;
    }
  | {
      readonly kind: "risk";
      readonly ref: GridRowEditableRef;
      readonly risk: RiskEntry;
      readonly deleteTitle: string;
      readonly deletePreview: string;
      readonly deleteSubtitle?: string;
    }
  | {
      readonly kind: "decision";
      readonly ref: GridRowEditableRef;
      readonly decision: DecisionEntry;
      readonly deleteTitle: string;
      readonly deletePreview: string;
      readonly deleteSubtitle?: string;
    };

export function toDialogProducts(data: MappedLeadForm): Product[] {
  return data.products.map((product) => ({
    ...product,
    stages: product.stages.map((stage) => ({ ...stage })),
  }));
}

export function toDialogRisks(data: MappedLeadForm): RiskEntry[] {
  return data.risks.map(toRiskEntry);
}

export function toDialogActivities(
  section: ReportSectionReadModel,
): readonly { id: string; name: string }[] {
  return section.activities.map((activity) => ({
    id: activity.activityId,
    name: activityDisplayTitle(activity),
  }));
}

export function ownPeriodRanks(data: MappedLeadForm): readonly number[] {
  return [...data.currentWeekItems, ...data.nextWeekItems]
    .map((item) => item.priorityRank)
    .filter((rank): rank is number => rank != null);
}

export function ownedStagesForProduct(
  section: ReportSectionReadModel,
  productId: string,
): readonly string[] {
  return (
    section.projects
      .find((project) => project.projectId === productId)
      ?.ownedStages.map((stage) => stage.stageName) ?? []
  );
}

interface InlineRecordQuery {
  readonly ref: GridRowEditableRef;
  readonly locale: AppLocale;
}

export function resolveSlideInlineRecord(
  section: ReportSectionReadModel,
  data: MappedLeadForm,
  { ref, locale = "en" }: Pick<InlineRecordQuery, "ref"> & Partial<InlineRecordQuery>,
): SlideInlineEditRecord | null {
  const query = { ref, locale };
  switch (ref.kind) {
    case "item":
      return resolveItemRecord(section, data, query);
    case "risk":
      return resolveRiskRecord(section, data, query);
    case "decision":
      return resolveDecisionRecord(section, data, query);
  }
}

function resolveItemRecord(
  section: ReportSectionReadModel,
  data: MappedLeadForm,
  { ref, locale }: InlineRecordQuery,
): SlideInlineEditRecord | null {
  const raw = section.items.find((item) => item.stableId === ref.stableId);
  if (!raw) return null;
  const list = raw.type === "current" ? data.currentWeekItems : data.nextWeekItems;
  const item = list.find((entry) => entry.id === raw.id);
  if (!item) return null;
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    kind: "item",
    ref,
    item: toKanbanItem(item),
    week: raw.type,
    deleteTitle: raw.type === "next" ? t("inlineEdit.deleteNextItem") : t("inlineEdit.deleteItem"),
    deletePreview: item.text,
    deleteSubtitle: t("inlineEdit.fromProduct", { name: item.productName }),
  };
}

function resolveRiskRecord(
  section: ReportSectionReadModel,
  data: MappedLeadForm,
  { ref, locale }: InlineRecordQuery,
): SlideInlineEditRecord | null {
  const raw = section.risks.find((risk) => risk.stableId === ref.stableId);
  if (!raw) return null;
  const risk = data.risks.find((entry) => entry.id === raw.id);
  if (!risk) return null;
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    kind: "risk",
    ref,
    risk: toRiskEntry(risk),
    deleteTitle: t("inlineEdit.deleteRisk"),
    deletePreview: risk.text || t("inlineEdit.noDescription"),
    deleteSubtitle: t("inlineEdit.riskSubtitle", {
      product: risk.productName,
      stages: stageDisplayList(risk.stageNames, locale) || t("inlineEdit.noStageSet"),
    }),
  };
}

function resolveDecisionRecord(
  section: ReportSectionReadModel,
  data: MappedLeadForm,
  { ref, locale }: InlineRecordQuery,
): SlideInlineEditRecord | null {
  const raw = section.decisions.find((decision) => decision.stableId === ref.stableId);
  if (!raw) return null;
  const decision = data.decisions.find((entry) => entry.id === raw.id);
  if (!decision) return null;
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    kind: "decision",
    ref,
    decision: toDecisionEntry(decision),
    deleteTitle: t("inlineEdit.deleteDecision"),
    deletePreview: decision.text || t("inlineEdit.noDescription"),
    deleteSubtitle: t("inlineEdit.decisionSubtitle", { owner: decision.owner }),
  };
}

function toKanbanItem(item: LeadKanbanItem): KanbanItem {
  return {
    ...item,
    stageNames: [...item.stageNames],
  };
}

function toRiskEntry(risk: LeadRiskEntry): RiskEntry {
  return {
    ...risk,
    stageNames: [...risk.stageNames],
  };
}

function toDecisionEntry(decision: LeadDecisionEntry): DecisionEntry {
  return {
    ...decision,
    stageNames: [...decision.stageNames],
  };
}

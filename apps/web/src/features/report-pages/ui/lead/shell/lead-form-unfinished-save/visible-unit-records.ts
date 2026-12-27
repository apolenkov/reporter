import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { statusLabel } from "../../../../../../shared/lib/status/status-presentation";
import {
  type DecisionEntry,
  type LeadFormLoadedViewModel,
  type RiskEntry,
  type StatusOverviewModel,
  type StatusOverviewUnit,
  unfinishedRecordLabel,
} from "../../../../../report-sections";

type VisibleRecords = Pick<LeadFormLoadedViewModel, "risks" | "decisions">;
type UnitRecord = NonNullable<StatusOverviewUnit["records"]>[number];

function foreignRecord(row: RiskEntry | DecisionEntry, locale: AppLocale): UnitRecord {
  const t = createTranslatorFor(locale, "leadOverview");
  const kind = "severity" in row ? "risk" : "decision";
  const details: [string, string | null][] = [[t("sh.i"), row.impact]];
  if ("severity" in row) {
    details.push(
      [t("sh.m"), row.mitigation],
      [t("sh.sv"), statusLabel(row.severity, "screen", locale)],
    );
  } else {
    details.push([t("sh.dl"), row.deadline]);
  }
  // Only the author's records have an edit target.
  return {
    key: `${kind}:${row.stableId ?? row.id}`,
    kind,
    recordId: row.id,
    text: row.text,
    authorName: "severity" in row ? row.authorName : row.owner,
    details,
  };
}

function forUnit(unit: StatusOverviewUnit, view: VisibleRecords, locale: AppLocale) {
  const own = (unit.records ?? []).map((record) => {
    const rows = record.kind === "risk" ? view.risks : view.decisions;
    const entry = rows.find((row) => row.id === record.recordId);
    if (!entry?.draftSaveState) return record;
    return { ...record, unfinishedLabel: unfinishedRecordLabel(entry.draftSaveState, locale) };
  });
  const others = [...view.risks, ...view.decisions].filter(
    (row) => row.foreign && (unit.kind === "product" ? row.productId : row.activityId) === unit.id,
  );
  const records = [...own, ...others.map((row) => foreignRecord(row, locale))];
  return {
    ...unit,
    records: records.toSorted((a, b) => Number(b.kind === "risk") - Number(a.kind === "risk")),
  };
}

// Visibility never changes the draft, readiness or the submission payload.
export function visibleUnitRecords(
  model: StatusOverviewModel,
  view: VisibleRecords | undefined,
  locale: AppLocale,
): StatusOverviewModel {
  if (!view) return model;
  return { ...model, units: model.units.map((unit) => forUnit(unit, view, locale)) };
}

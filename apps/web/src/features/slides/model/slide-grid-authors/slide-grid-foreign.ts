import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { CrossAuthorContentRow } from "../../../report-sections";
import {
  type GridColumnKey,
  type GridRow,
  itemToneEntry,
  rowProse,
  sortStageNames,
} from "./slide-grid-rows";

export interface ForeignGridRow {
  readonly row: GridRow;
  readonly productId: string;
  readonly column: GridColumnKey;
}

// Author identity shared by every row of one co-owner.
type ForeignRowBase = Pick<GridRow, "authorId">;

const toForeignItemRow =
  (base: ForeignRowBase, locale: AppLocale) =>
  (item: CrossAuthorContentRow["items"][number]): ForeignGridRow => {
    const { tone, hoverLabel } = itemToneEntry(item.workflowStatus, locale);
    return {
      productId: item.projectId,
      column: item.type === "next" ? "next" : "current",
      row: {
        ...base,
        id: item.id,
        text: item.text.trim(),
        tone,
        hoverLabel,
        stageNames: sortStageNames(item.stageNames),
      },
    };
  };

const toForeignRiskRow =
  (base: ForeignRowBase, locale: AppLocale) =>
  (risk: CrossAuthorContentRow["risks"][number]): ForeignGridRow => {
    const tCommon = createTranslatorFor(locale, "common");
    const tSlides = createTranslatorFor(locale, "siteSlides");
    const blocked = risk.severity === "blocked";
    const details = [
      ...(risk.impact.trim().length > 0
        ? [{ label: tSlides("rows.detailImpact"), text: risk.impact.trim() }]
        : []),
      ...(risk.mitigation.trim().length > 0
        ? [{ label: tSlides("rows.detailMitigation"), text: risk.mitigation.trim() }]
        : []),
    ];
    return {
      productId: risk.projectId,
      column: "risks",
      row: {
        ...base,
        id: risk.id,
        text: risk.risk.trim(),
        tone: blocked ? "blocked" : "at-risk",
        hoverLabel: blocked ? tCommon("statuses.blocked") : tCommon("statuses.atRisk"),
        ...(details.length === 0 ? {} : { details }),
        ...rowProse(risk.impact, risk.mitigation),
        stageNames: sortStageNames(risk.stageNames),
      },
    };
  };

const toForeignDecisionRow =
  (base: ForeignRowBase, locale: AppLocale) =>
  (decision: CrossAuthorContentRow["decisions"][number]): ForeignGridRow => {
    const tSlides = createTranslatorFor(locale, "siteSlides");
    const impact = decision.impact.trim();
    return {
      productId: decision.productId,
      column: "decisions",
      row: {
        ...base,
        id: decision.id,
        text: decision.text.trim(),
        tone: "note",
        hoverLabel: tSlides("rows.toneDecision"),
        ...(impact.length === 0
          ? {}
          : { details: [{ label: tSlides("rows.detailImpact"), text: impact }] }),
        ...rowProse(impact),
        stageNames: sortStageNames(decision.stageNames),
      },
    };
  };

// Everyone-mode co-owner rows keep real author identity; foreign rows are never ranked.
export function buildForeignRows(
  foreign: readonly CrossAuthorContentRow[],
  locale: AppLocale = "en",
): ForeignGridRow[] {
  return foreign.flatMap((ca) => {
    const base: ForeignRowBase = {
      authorId: ca.authorId,
    };
    return [
      ...ca.items.map(toForeignItemRow(base, locale)),
      ...ca.risks.map(toForeignRiskRow(base, locale)),
      ...ca.decisions.map(toForeignDecisionRow(base, locale)),
    ];
  });
}

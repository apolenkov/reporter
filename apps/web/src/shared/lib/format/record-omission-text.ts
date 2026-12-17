import type { RecordOmissionSummary } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

// The kinds left out, each with its count: "2 unfinished risks".
function omittedKinds(summary: RecordOmissionSummary, locale: AppLocale): readonly string[] {
  const t = createTranslatorFor(locale, "leadShell");
  return [
    ...(summary.risks > 0 ? [t("omissions.unfinishedRisk", { count: summary.risks })] : []),
    ...(summary.decisions > 0
      ? [t("omissions.unfinishedDecision", { count: summary.decisions })]
      : []),
  ];
}

function joinedKinds(summary: RecordOmissionSummary, locale: AppLocale): string | null {
  const kinds = omittedKinds(summary, locale);
  if (kinds.length === 0) return null;
  const conjunction = createTranslatorFor(locale, "leadShell")("omissions.and");
  return kinds.join(` ${conjunction} `);
}

/**
 * What a reader is told about risks and decisions their authors have not
 * finished: such records stay with the author and never appear in the report
 * (openspec: viewer-report-navigation). Null when nothing is left out.
 *
 * A report frozen before counting is `unknown` in the data and silent here:
 * unfinished records could not be stored until counting shipped with them, so
 * such a report left nothing out and a warning on it would be false.
 */
export function recordOmissionNoticeText(
  summary: RecordOmissionSummary,
  locale: AppLocale = "en",
): string | null {
  const kinds = joinedKinds(summary, locale);
  return kinds === null
    ? null
    : createTranslatorFor(locale, "leadShell")("omissions.record", { kinds });
}

/**
 * What publishing leaves behind, said before the Head confirms it. The total
 * covers every group, as the publication does; without one nothing is said.
 */
export function publishOmissionNote(
  summary: RecordOmissionSummary | undefined,
  locale: AppLocale = "en",
): string | undefined {
  if (summary === undefined) return undefined;
  const kinds = joinedKinds(summary, locale);
  return kinds === null
    ? undefined
    : createTranslatorFor(locale, "leadShell")("omissions.publish", { kinds });
}

/**
 * What a search is told it cannot reach (openspec: search-contract-precision).
 * It describes the searched corpus and never says an omitted record matched.
 */
export function searchOmissionNote(
  summary: RecordOmissionSummary,
  locale: AppLocale = "en",
): string | null {
  const kinds = joinedKinds(summary, locale);
  return kinds === null
    ? null
    : createTranslatorFor(locale, "leadShell")("omissions.search", { kinds });
}

/**
 * What the report assistant is told it cannot read. Like the search note it
 * describes the readable corpus and never says an omitted record matched.
 */
export function assistantOmissionNote(
  summary: RecordOmissionSummary,
  locale: AppLocale = "en",
): string | null {
  const kinds = joinedKinds(summary, locale);
  return kinds === null
    ? null
    : createTranslatorFor(locale, "leadShell")("omissions.assistant", { kinds });
}

/**
 * One period's line in the analytics disclosure (openspec:
 * analytics-query-correctness): what its figures leave out. Null when the
 * period leaves nothing out.
 */
export function periodOmissionNote(
  summary: RecordOmissionSummary,
  locale: AppLocale = "en",
): string | null {
  return joinedKinds(summary, locale);
}

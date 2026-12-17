import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { formSectionOf, sectionToDraftPayload } from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

interface PendingRecord {
  id: string;
  label: string;
  overviewFocus: string;
  fields: string;
}
function pendingOverviewFocus(
  product: string | null | undefined,
  activity: string | null | undefined,
): string {
  if (product) return `product:${product}`;
  if (activity) return `activity:${activity}`;
  return "report-details";
}
const PENDING_KIND_KEYS = {
  item: "overview.kindItem",
  risk: "overview.kindRisk",
  decision: "overview.kindDecision",
} as const;

type PendingRecordKind = keyof typeof PENDING_KIND_KEYS;

function records(
  section: ReportSectionReadModel,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
) {
  const payload = sectionToDraftPayload(section);
  const indexed = new Map<string, PendingRecord>();
  function add(
    kind: PendingRecordKind,
    row: {
      stableId?: string | null | undefined;
      activityId?: string | null | undefined;
      id?: string | undefined;
    },
    text: string,
    product: string | null | undefined,
  ) {
    const { stableId, activityId: activity } = row;
    const id = `unsaved:${kind}:${stableId ?? indexed.size}`;
    const overviewFocus = pendingOverviewFocus(product, activity);
    const old = indexed.get(id);
    const kindLabel = t(PENDING_KIND_KEYS[kind]);
    indexed.set(id, {
      id,
      overviewFocus,
      label: t("overview.unsaved", { kind: kindLabel, text }),
      fields: (old?.fields ?? "") + JSON.stringify({ ...row, id: undefined }),
    });
  }
  for (const item of payload.items) add("item", item, item.text, item.projectId);
  for (const risk of payload.risks) add("risk", risk, risk.risk, risk.projectId);
  for (const decision of payload.decisions)
    add("decision", decision, decision.text, decision.productId);
  return indexed;
}

export function overviewPendingRecords(
  editor: ReadyEditor | null,
  locale: AppLocale = "en",
): PendingRecord[] {
  const t = createTranslatorFor(locale, "leadErrors");
  if (!editor) return [];
  const saved = editor.view.data.byPeriodData?.section;
  if (
    saved?.reportSectionId !== editor.draft.section.reportSectionId ||
    !(editor.draft.autosave.dirty || editor.draft.autosave.isInFlight)
  )
    return [];
  const before = records(formSectionOf(saved), t);
  const after = records(editor.draft.section, t);
  const pending: PendingRecord[] = [];
  for (const [key, row] of new Map([...before, ...after])) {
    if (before.get(key)?.fields !== after.get(key)?.fields) pending.push(row);
  }
  return pending;
}

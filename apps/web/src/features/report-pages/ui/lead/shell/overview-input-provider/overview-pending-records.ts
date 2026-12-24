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

interface PendingSource {
  readonly kind: PendingRecordKind;
  readonly row: {
    stableId?: string | null | undefined;
    activityId?: string | null | undefined;
    id?: string | undefined;
  };
  readonly text: string;
  readonly product: string | null | undefined;
}

function addPendingRecord(
  indexed: Map<string, PendingRecord>,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
  { kind, row, text, product }: PendingSource,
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

function records(
  section: ReportSectionReadModel,
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
) {
  const payload = sectionToDraftPayload(section);
  const indexed = new Map<string, PendingRecord>();
  for (const item of payload.items)
    addPendingRecord(indexed, t, {
      kind: "item",
      row: item,
      text: item.text,
      product: item.projectId,
    });
  for (const risk of payload.risks)
    addPendingRecord(indexed, t, {
      kind: "risk",
      row: risk,
      text: risk.risk,
      product: risk.projectId,
    });
  for (const decision of payload.decisions)
    addPendingRecord(indexed, t, {
      kind: "decision",
      row: decision,
      text: decision.text,
      product: decision.productId,
    });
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

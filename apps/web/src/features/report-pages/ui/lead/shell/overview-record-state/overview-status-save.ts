import type { ItemWorkflowStatus } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { ItemStatusInput, StatusOverviewItem } from "../../../../../report-sections";
import { buildSetItemStatusPatch, itemStatusRiskText } from "../../../../../report-sections";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
interface StatusSaveRequest {
  readonly item: StatusOverviewItem;
  readonly status: ItemWorkflowStatus;
  readonly input?: ItemStatusInput;
}

export function saveOverviewStatus(
  editor: ReadyEditor,
  { item, status, input = {} }: StatusSaveRequest,
  locale: AppLocale = "en",
): Promise<string | null> {
  const t = createTranslatorFor(locale, "leadErrors");
  if (editor.view.viewModel.isReadOnly) return Promise.resolve(t("overview.reportReadOnlyReload"));
  const recordId = item.recordId;
  const source =
    typeof recordId === "string"
      ? editor.draft.section.items.find((row) => row.id === recordId)
      : undefined;
  if (!source?.id || source.resolution != null || editor.draft.section.status !== "draft")
    return Promise.resolve(t("overview.updateNoLongerAvailable"));
  const risk = itemStatusRiskText(editor.draft.section, source);
  if (risk) return Promise.resolve(t("overview.setByRisk", { risk }));
  const patch = buildSetItemStatusPatch(editor.draft.section, source.id, { status, input });
  if (!patch) return Promise.resolve(t("overview.addStatusInput"));
  editor.draft.apply(patch);
  return Promise.resolve(null);
}

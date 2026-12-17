import { useTranslations } from "../../../../../../i18n/provider";
import type { StatusOverviewItem } from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import { useOverviewStagesSave, useOverviewStatusSave } from "./use-overview-status-save";
export function useSetItemStages(
  editor: ReadyEditor | null,
  isReadOnly: boolean,
  dialog: OverviewItemDialogState | null,
) {
  const t = useTranslations("leadErrors");
  const saveStages = useOverviewStagesSave(editor);
  return (item: StatusOverviewItem, stageNames: readonly string[]): Promise<string | null> => {
    if (!editor || isReadOnly || dialog || !item.recordId || !item.editTarget)
      return Promise.resolve(t("overview.reportNotEditableNow"));
    return saveStages(item, stageNames);
  };
}

export function useSetItemStatus(
  editor: ReadyEditor | null,
  isReadOnly: boolean,
  dialog: OverviewItemDialogState | null,
) {
  const t = useTranslations("leadErrors");
  const saveStatus = useOverviewStatusSave(editor);
  return (
    item: StatusOverviewItem,
    status: Parameters<typeof saveStatus>[1],
    _focusKey?: string,
    input: Parameters<typeof saveStatus>[2] = {},
  ): Promise<string | null> => {
    if (!editor || isReadOnly || dialog || !item.recordId || !item.editTarget)
      return Promise.resolve(t("overview.reportNotEditableNow"));
    return saveStatus(item, status, input);
  };
}

import type { ItemWorkflowStatus } from "@weeklyreport/shared";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { ItemStatusInput, StatusOverviewItem } from "../../../../../report-sections";
import { ownedStagesForProject } from "../../../../../report-sections";
import { saveOverviewStatus } from "../overview-record-state/overview-status-save";
import { useEditorSettle } from "../retained-record-copy-form/use-editor-settle";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

const UPDATE_UNAVAILABLE = "overview.updateNoLongerAvailable" as const;

export function useOverviewStatusSave(editor: ReadyEditor | null) {
  const t = useTranslations("leadErrors");
  const locale = useAppLocale();
  const { until, latest } = useEditorSettle(editor);
  return async (
    item: StatusOverviewItem,
    status: ItemWorkflowStatus,
    input: ItemStatusInput = {},
  ): Promise<string | null> => {
    const requested = latest.current;
    if (!requested?.generation) return t(UPDATE_UNAVAILABLE);
    const ready = requested.outcomes.pending
      ? await until((candidate) => !candidate.outcomes.pending)
      : requested;
    if (!ready) return t("overview.waitCurrentUpdate");
    if (
      ready.generation !== requested.generation ||
      ready.draft.section.authorId !== requested.draft.section.authorId
    )
      return t("overview.contextChangedReload");
    const source = ready.draft.section.items.find((row) =>
      item.stableId !== null
        ? row.stableId === item.stableId
        : item.recordId !== null && row.id === item.recordId,
    );
    if (!source?.id) return t(UPDATE_UNAVAILABLE);
    return saveOverviewStatus(
      ready,
      {
        item: { ...item, recordId: source.id },
        status,
        input,
      },
      locale,
    );
  };
}

export function useOverviewStagesSave(editor: ReadyEditor | null) {
  const t = useTranslations("leadErrors");
  const { until, latest } = useEditorSettle(editor);
  return async (
    item: StatusOverviewItem,
    stageNames: readonly string[],
  ): Promise<string | null> => {
    const requested = latest.current;
    if (!requested?.generation) return t(UPDATE_UNAVAILABLE);
    const ready = requested.outcomes.pending
      ? await until((candidate) => !candidate.outcomes.pending)
      : requested;
    if (!ready) return t("overview.waitCurrentUpdate");
    if (
      ready.generation !== requested.generation ||
      ready.draft.section.authorId !== requested.draft.section.authorId
    )
      return t("overview.contextChangedReload");
    if (ready.view.viewModel.isReadOnly) return t("overview.reportReadOnlyReload");
    // Current and Next may share one stableId; pick the occurrence the card shows.
    const source = ready.draft.section.items.find(
      (row) =>
        row.type === item.source &&
        (item.stableId !== null
          ? row.stableId === item.stableId
          : item.recordId !== null && row.id === item.recordId),
    );
    if (
      !source?.id ||
      !source.projectId ||
      source.resolution != null ||
      ready.draft.section.status !== "draft" ||
      source.type !== item.source ||
      item.needsConfirmation ||
      item.editTarget?.focusNextStep ||
      !item.editTarget
    )
      return t(UPDATE_UNAVAILABLE);
    const owned = ownedStagesForProject(ready.draft.section, source.projectId);
    if (
      stageNames.length === 0 ||
      stageNames.some((name) => !owned.includes(name) && !source.stageNames.includes(name))
    )
      return t("validation.selectOwnedStage");
    ready.draft.apply({
      kind: "item-patch",
      itemId: source.id,
      patch: { stageNames: [...stageNames] },
    });
    return null;
  };
}

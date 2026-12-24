import type { ItemWorkflowStatus } from "@weeklyreport/shared";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { ItemStatusInput, StatusOverviewItem } from "../../../../../report-sections";
import { ownedStagesForProject } from "../../../../../report-sections";
import { saveOverviewStatus } from "../overview-record-state/overview-status-save";
import { useEditorSettle } from "../retained-record-copy-form/use-editor-settle";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type SectionRecord = ReadyEditor["draft"]["section"]["items"][number];

const UPDATE_UNAVAILABLE = "overview.updateNoLongerAvailable" as const;

// The wait must end on the same report of the same author.
function isSameContext(ready: ReadyEditor, requested: ReadyEditor): boolean {
  return (
    ready.generation === requested.generation &&
    ready.draft.section.authorId === requested.draft.section.authorId
  );
}

const isIdle = (candidate: ReadyEditor) => !candidate.outcomes.pending;

// The card's record, matched by stableId and by record id without one.
function isCardRecord(row: SectionRecord, item: StatusOverviewItem): boolean {
  return item.stableId !== null
    ? row.stableId === item.stableId
    : item.recordId !== null && row.id === item.recordId;
}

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
    const ready = requested.outcomes.pending ? await until(isIdle) : requested;
    if (!ready) return t("overview.waitCurrentUpdate");
    if (!isSameContext(ready, requested)) return t("overview.contextChangedReload");
    const source = ready.draft.section.items.find((row) => isCardRecord(row, item));
    if (!source?.id) return t(UPDATE_UNAVAILABLE);
    const update = { item: { ...item, recordId: source.id }, status, input };
    return saveOverviewStatus(ready, update, locale);
  };
}

function isStageTarget(item: StatusOverviewItem): boolean {
  return !item.needsConfirmation && !item.editTarget?.focusNextStep && !!item.editTarget;
}

// Current and Next may share one stableId; pick the occurrence the card shows.
function stageRecord(ready: ReadyEditor, item: StatusOverviewItem) {
  const source = ready.draft.section.items.find(
    (row) => row.type === item.source && isCardRecord(row, item),
  );
  if (
    !source?.id ||
    !source.projectId ||
    source.resolution != null ||
    ready.draft.section.status !== "draft" ||
    source.type !== item.source ||
    !isStageTarget(item)
  )
    return null;
  return { id: source.id, projectId: source.projectId, stageNames: source.stageNames };
}

interface StageChange {
  readonly item: StatusOverviewItem;
  readonly stageNames: readonly string[];
}

function applyStages(
  ready: ReadyEditor,
  { item, stageNames }: StageChange,
  t: AppTranslator<"leadErrors">,
): string | null {
  if (ready.view.viewModel.isReadOnly) return t("overview.reportReadOnlyReload");
  const source = stageRecord(ready, item);
  if (!source) return t(UPDATE_UNAVAILABLE);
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
    const ready = requested.outcomes.pending ? await until(isIdle) : requested;
    if (!ready) return t("overview.waitCurrentUpdate");
    if (!isSameContext(ready, requested)) return t("overview.contextChangedReload");
    return applyStages(ready, { item, stageNames }, t);
  };
}

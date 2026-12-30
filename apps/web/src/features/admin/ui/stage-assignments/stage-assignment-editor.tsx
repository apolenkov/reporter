"use client";

import { type JSX, useId, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import { AdminQueryIssue } from "../../../../shared/ui/feedback/admin-states/admin-query-issue";
import { AdminTabSkeleton } from "../../../../shared/ui/feedback/admin-states/admin-skeleton";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import {
  useStageAssignmentData,
  useStageAssignmentMutations,
} from "../../model/timezone-options/use-stage-assignments";
import { type Choices, PhoneStages } from "./phone-stages";
import { StageAssignmentRefusal } from "./stage-assignment-refusal";
import { type ChoiceProps, DesktopStage, type StageChoice } from "./stage-choice";
import { useStageDraft } from "./stage-drafts";

interface StageAssignmentEditorProps {
  readonly projectId: string;
  readonly projectName: string;
  readonly leads: readonly AdminUserView[];
}
type StageData = ReturnType<typeof useStageAssignmentData>;
type StageWrites = ReturnType<typeof useStageAssignmentMutations>;

interface Editor extends Pick<StageAssignmentEditorProps, "projectId" | "projectName"> {
  readonly data: StageData;
  readonly writes: StageWrites;
  readonly draft: ReturnType<typeof useStageDraft>;
}

function handlers(
  { writes, projectId }: Editor,
  { id, assignment }: StageChoice,
  draft: ReturnType<typeof useStageDraft>,
) {
  return {
    onCheck: (required: boolean) => {
      draft.set(id, required);
      if (!required && assignment)
        writes.deleteMut.mutate({ id: assignment.id, expectedUserId: assignment.userId });
    },
    onSelect: (userId: string) => {
      writes.saveMut.mutate({
        userId,
        stageId: id,
        projectId,
        expectedUserId: assignment?.userId ?? null,
      });
    },
  };
}

function phoneSave({ writes, projectId, draft }: Editor): Choices["save"] {
  return async ({ original, checked, userId }) => {
    const { id, assignment } = original;
    const expectedUserId = assignment?.userId ?? null;
    if (!checked && assignment) {
      await writes.deleteMut.mutateAsync({ id: assignment.id, expectedUserId: assignment.userId });
    } else if (checked && userId && userId !== expectedUserId) {
      await writes.saveMut.mutateAsync({ projectId, stageId: id, userId, expectedUserId });
    }
    draft.set(id, checked && !userId);
  };
}

function useChoices(editor: Editor): Choices {
  const locale = useAppLocale();
  const { writes, draft, projectName } = editor;
  const { stages, assignments, filteredLeads: leads } = editor.data;
  const assignmentByStage = new Map(assignments.map((a) => [a.stageId, a]));
  const hintId = useId();
  const busy = writes.saveMut.isPending || writes.deleteMut.isPending;
  const rows = stages.map(({ id, name }): ChoiceProps => {
    const assignment = assignmentByStage.get(id);
    const choice = {
      id,
      label: stageDisplayName(name, locale),
      assignment,
      checked: Boolean(assignment) || draft.has(id),
    };
    const actions = handlers(editor, choice, draft);
    return { choice, projectName, leads, disabled: busy, hintId, ...actions };
  });
  const names = rows.flatMap(({ choice }) =>
    choice.checked && !choice.assignment ? [choice.label] : [],
  );
  const refusal = <StageAssignmentRefusal {...{ writes, stages, leads, assignmentByStage }} />;
  return { rows, names, projectName, busy, refusal, save: phoneSave(editor) };
}

// Keep the phone editor mounted across resizes until the user closes it.
function StageGrid(editor: Editor) {
  const t = useTranslations("adminCore");
  const choices = useChoices(editor);
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  if (phone || open) return <PhoneStages {...choices} open={open} setOpen={setOpen} />;
  const { rows, names, refusal } = choices;
  return (
    <div className="space-y-3 pt-3">
      <div>
        <h3 className="text-sm font-semibold">{t("products.stages.required")}</h3>
        {names.length > 0 && (
          <p
            role="status"
            id={rows[0]?.hintId}
            className="mt-1 text-sm text-[var(--color-status-at-risk-fg)]"
          >
            {t("products.stages.hint", { names: names.join(", "), count: names.length })}
          </p>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2 xl:grid-cols-7">
        {rows.map((row) => (
          <DesktopStage key={row.choice.id} {...row} />
        ))}
      </div>
      {refusal}
    </div>
  );
}

function StaleStages({ data }: { readonly data: StageData }) {
  return data.stale ? (
    <StaleDataNotice
      updatedAt={data.stale.updatedAt}
      retrying={data.stale.retrying}
      onRetry={data.refetch}
    />
  ) : null;
}

export function StageAssignmentEditor({
  projectId,
  projectName,
  leads,
}: StageAssignmentEditorProps): JSX.Element {
  const t = useTranslations("adminCore");
  const data = useStageAssignmentData(projectId, leads);
  const draft = useStageDraft(projectId);
  const writes = useStageAssignmentMutations((stageId) => {
    draft.set(stageId, false);
  });
  const label = t("products.stages.loadingAria", { project: projectName });
  if (data.isLoading) return <AdminTabSkeleton variant="form" label={label} />;
  if (data.isError)
    return <AdminQueryIssue description={t("products.stages.loadError")} onRetry={data.refetch} />;
  return (
    <>
      <StaleStages data={data} />
      {data.stages.length === 0 ? (
        <p className="mt-3 text-compact text-muted-foreground">{t("products.stages.empty")}</p>
      ) : (
        <StageGrid {...{ data, draft, writes, projectId, projectName }} />
      )}
    </>
  );
}

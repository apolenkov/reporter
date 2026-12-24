"use client";

import { shortName, type StageAssignment } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import type { useStageAssignmentMutations } from "../../model/timezone-options/use-stage-assignments";

interface StageAssignmentRefusalProps {
  readonly writes: ReturnType<typeof useStageAssignmentMutations>;
  readonly stages: readonly { readonly id: string; readonly name: string }[];
  readonly leads: readonly AdminUserView[];
  readonly assignmentByStage: ReadonlyMap<string, StageAssignment>;
}

interface RefusedChoiceProps {
  readonly stageName: string;
  readonly leadName: string;
  readonly onApply: () => void;
}

function RefusedChoice({ stageName, leadName, onApply }: RefusedChoiceProps) {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  return (
    <>
      <p className="font-medium">{t("shell.recordChanged")}</p>
      <p>
        {t("products.stages.refusedChoice", {
          stage: stageDisplayName(stageName, locale),
          name: leadName,
        })}
      </p>
      <Button type="button" variant="outline" onClick={onApply}>
        {t("products.stages.assignRefused", { name: leadName })}
      </Button>
    </>
  );
}

const ALERT_CLASS =
  "col-span-full space-y-2 rounded-[var(--radius-sm)] border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] p-3 text-compact text-[var(--color-status-at-risk-fg)]";

// The selects show what is stored now, so a refused pick is kept here: the
// administrator sees it was not saved and can still apply it over the new value.
export function StageAssignmentRefusal({
  writes: { saveMut, deleteMut },
  stages,
  leads,
  assignmentByStage,
}: StageAssignmentRefusalProps): JSX.Element | null {
  const t = useTranslations("adminCore");
  // Only the latest write speaks: a later one supersedes an older refusal.
  const removalIsLatest = deleteMut.submittedAt > saveMut.submittedAt;
  if (!isRecordChangedError(removalIsLatest ? deleteMut.error : saveMut.error)) return null;
  const choice = removalIsLatest ? undefined : saveMut.variables;
  const lead = leads.find((candidate) => candidate.id === choice?.userId);
  const stage = stages.find((candidate) => candidate.id === choice?.stageId);
  return (
    <div role="alert" className={ALERT_CLASS}>
      {choice && lead && stage ? (
        <RefusedChoice
          stageName={stage.name}
          leadName={shortName(lead)}
          onApply={() => {
            const expectedUserId = assignmentByStage.get(choice.stageId)?.userId ?? null;
            saveMut.mutate({ ...choice, expectedUserId });
          }}
        />
      ) : (
        <p>{t("shell.recordChangedListRefreshed")}</p>
      )}
    </div>
  );
}

"use client";

import { shortName, shortNameFromName } from "@weeklyreport/shared";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import { stageColorVar } from "../../../../shared/lib/format/stage-presentation";
import { AdminQueryIssue } from "../../../../shared/ui/feedback/admin-states/admin-query-issue";
import { AdminTabSkeleton } from "../../../../shared/ui/feedback/admin-states/admin-skeleton";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import type { AdminUserView, StageName } from "../../model/admin-types/admin-types";
import {
  useStageAssignmentData,
  useStageAssignmentMutations,
} from "../../model/timezone-options/use-stage-assignments";
import { StageAssignmentRefusal } from "./stage-assignment-refusal";

// stage.name is DB data cast to StageName; an unknown stage yields the muted
// fallback instead of an error-coloured dot.
function stageColorOf(stageName: StageName): string {
  return stageColorVar(stageName);
}

interface StageCellProps {
  readonly stage: { readonly id: string; readonly name: string };
  readonly assignment:
    | {
        readonly id: string;
        readonly userId: string;
        readonly userName?: string | undefined;
      }
    | undefined;
  readonly projectId: string;
  readonly projectName: string;
  readonly leads: readonly AdminUserView[];
  readonly disabled: boolean;
  readonly onAssign: (stageId: string, userId: string) => void;
  readonly onClear: (assignmentId: string) => void;
}

// One editable slot: the API treats (projectId, stageId) as a single
// assignment, so picking a different lead replaces the assignee instead of
// adding a second row, and clearing the select deletes the row.
function StageCell({
  stage,
  assignment,
  projectId,
  projectName,
  leads,
  disabled,
  onAssign,
  onClear,
}: StageCellProps) {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const stageName = stage.name as StageName;
  const stageLabel = stageDisplayName(stageName, locale);
  const currentAssignee = assignment?.userId ?? "";
  // A stored assignee outside the eligible lead list (regrouped,
  // deactivated) still holds the slot: surface it as a disabled option so
  // the select keeps the value instead of rendering as unassigned.
  const isRetainedAssignee =
    assignment !== undefined && !leads.some((lead) => lead.id === currentAssignee);
  const selectId = `${projectId}-${stage.id}`;

  function handleChange(nextUserId: string) {
    if (!nextUserId) {
      if (assignment) onClear(assignment.id);
      return;
    }
    if (nextUserId === currentAssignee) return;
    onAssign(stage.id, nextUserId);
  }

  return (
    <div className="space-y-1">
      <label
        htmlFor={selectId}
        className="flex items-center justify-center gap-1 text-center text-xs font-semibold uppercase tracking-wider text-[var(--color-foreground)]"
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: stageColorOf(stageName) }}
        />
        {stageLabel}
      </label>
      <Select
        id={selectId}
        name={selectId}
        autoComplete="off"
        data-interaction-effect="mutation-required"
        value={currentAssignee}
        onChange={(e) => {
          handleChange(e.target.value);
        }}
        disabled={disabled}
        // A dashed outline marks the coverage gap of a stage without an owner.
        className={currentAssignee ? undefined : "border-dashed text-muted-foreground"}
        aria-label={t("products.stages.assignAria", { stage: stageLabel, project: projectName })}
      >
        <option value="">{t("products.stages.unassigned")}</option>
        {isRetainedAssignee ? (
          <option value={currentAssignee} disabled>
            {shortNameFromName(assignment.userName ?? "") || currentAssignee}
          </option>
        ) : null}
        {leads.map((lead) => (
          <option key={lead.id} value={lead.id}>
            {shortName(lead)}
          </option>
        ))}
      </Select>
    </div>
  );
}

const NOTICE_TONE_CLASS = {
  muted: "text-[var(--color-muted-foreground)]",
} as const;

function StageEditorNotice({
  tone,
  children,
}: {
  readonly tone: keyof typeof NOTICE_TONE_CLASS;
  readonly children: ReactNode;
}) {
  return <p className={`mt-3 text-compact ${NOTICE_TONE_CLASS[tone]}`}>{children}</p>;
}

interface StageAssignmentEditorProps {
  readonly projectId: string;
  readonly projectName: string;
  readonly leads: readonly AdminUserView[];
}

export function StageAssignmentEditor({
  projectId,
  projectName,
  leads,
}: StageAssignmentEditorProps): JSX.Element {
  const t = useTranslations("adminCore");
  const { stages, assignments, filteredLeads, isLoading, isError, stale, refetch } =
    useStageAssignmentData(projectId, leads);
  const { saveMut, deleteMut } = useStageAssignmentMutations();

  if (isLoading) {
    return (
      <AdminTabSkeleton
        variant="form"
        label={t("products.stages.loadingAria", { project: projectName })}
      />
    );
  }

  if (isError) {
    return <AdminQueryIssue description={t("products.stages.loadError")} onRetry={refetch} />;
  }

  const notice = stale ? (
    <StaleDataNotice updatedAt={stale.updatedAt} retrying={stale.retrying} onRetry={refetch} />
  ) : null;

  if (stages.length === 0) {
    return (
      <>
        {notice}
        <StageEditorNotice tone="muted">{t("products.stages.empty")}</StageEditorNotice>
      </>
    );
  }

  const assignmentByStage = new Map(assignments.map((a) => [a.stageId, a]));

  return (
    <>
      {notice}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {stages.map((stage) => (
          <StageCell
            key={stage.id}
            stage={stage}
            assignment={assignmentByStage.get(stage.id)}
            projectId={projectId}
            projectName={projectName}
            leads={filteredLeads}
            disabled={saveMut.isPending || deleteMut.isPending}
            onAssign={(stageId, userId) => {
              const expectedUserId = assignmentByStage.get(stageId)?.userId ?? null;
              saveMut.mutate({ userId, stageId, projectId, expectedUserId });
            }}
            onClear={(assignmentId) => {
              const expectedUserId = assignmentByStage.get(stage.id)?.userId;
              deleteMut.mutate({ id: assignmentId, expectedUserId });
            }}
          />
        ))}
        <StageAssignmentRefusal
          writes={{ saveMut, deleteMut }}
          stages={stages}
          leads={filteredLeads}
          assignmentByStage={assignmentByStage}
        />
      </div>
    </>
  );
}

"use client";

import { shortName, shortNameFromName } from "@weeklyreport/shared";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import { stageColorVar } from "../../../../shared/lib/format/stage/stage-presentation";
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

function StageLabel({
  selectId,
  stageName,
}: {
  readonly selectId: string;
  readonly stageName: StageName;
}) {
  const locale = useAppLocale();
  return (
    <label
      htmlFor={selectId}
      className="flex items-center justify-center gap-1 text-center text-xs font-semibold uppercase tracking-wider text-[var(--color-foreground)]"
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: stageColorOf(stageName) }}
      />
      {stageDisplayName(stageName, locale)}
    </label>
  );
}

// A stored assignee outside the eligible lead list (regrouped,
// deactivated) still holds the slot: surface it as a disabled option so
// the select keeps the value instead of rendering as unassigned.
function RetainedAssigneeOption({
  assignment,
  leads,
}: Pick<StageCellProps, "assignment" | "leads">) {
  if (assignment === undefined || leads.some((lead) => lead.id === assignment.userId)) return null;
  return (
    <option value={assignment.userId} disabled>
      {shortNameFromName(assignment.userName ?? "") || assignment.userId}
    </option>
  );
}

function AssigneeOptions({ assignment, leads }: Pick<StageCellProps, "assignment" | "leads">) {
  const t = useTranslations("adminCore");
  return (
    <>
      <option value="">{t("products.stages.unassigned")}</option>
      <RetainedAssigneeOption assignment={assignment} leads={leads} />
      {leads.map((lead) => (
        <option key={lead.id} value={lead.id}>
          {shortName(lead)}
        </option>
      ))}
    </>
  );
}

function pickAssignee(
  { stage, assignment, onAssign, onClear }: StageCellProps,
  nextUserId: string,
): void {
  if (!nextUserId) {
    if (assignment) onClear(assignment.id);
    return;
  }
  if (nextUserId === (assignment?.userId ?? "")) return;
  onAssign(stage.id, nextUserId);
}

// One editable slot: the API treats (projectId, stageId) as a single
// assignment, so picking a different lead replaces the assignee instead of
// adding a second row, and clearing the select deletes the row.
function StageCell(props: StageCellProps) {
  const { stage, assignment, projectName } = props;
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const stageName = stage.name as StageName;
  const stageLabel = stageDisplayName(stageName, locale);
  const currentAssignee = assignment?.userId ?? "";
  const selectId = `${props.projectId}-${stage.id}`;
  return (
    <div className="space-y-1">
      <StageLabel selectId={selectId} stageName={stageName} />
      <Select
        id={selectId}
        name={selectId}
        autoComplete="off"
        data-interaction-effect="mutation-required"
        value={currentAssignee}
        onChange={(e) => {
          pickAssignee(props, e.target.value);
        }}
        disabled={props.disabled}
        // A dashed outline marks the coverage gap of a stage without an owner.
        className={currentAssignee ? undefined : "border-dashed text-muted-foreground"}
        aria-label={t("products.stages.assignAria", { stage: stageLabel, project: projectName })}
      >
        <AssigneeOptions assignment={assignment} leads={props.leads} />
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

type StageData = ReturnType<typeof useStageAssignmentData>;
type StageWrites = ReturnType<typeof useStageAssignmentMutations>;

interface StageGridProps {
  readonly projectId: string;
  readonly projectName: string;
  readonly stages: StageData["stages"];
  readonly assignments: StageData["assignments"];
  readonly leads: StageData["filteredLeads"];
  readonly writes: StageWrites;
}

type AssignmentHandlersInput = Pick<StageGridProps, "projectId" | "writes"> & {
  readonly assignmentByStage: ReadonlyMap<string, StageData["assignments"][number]>;
};

function assignmentHandlers(
  { projectId, assignmentByStage, writes }: AssignmentHandlersInput,
  stage: StageData["stages"][number],
) {
  return {
    onAssign: (stageId: string, userId: string) => {
      const expectedUserId = assignmentByStage.get(stageId)?.userId ?? null;
      writes.saveMut.mutate({ userId, stageId, projectId, expectedUserId });
    },
    onClear: (assignmentId: string) => {
      const expectedUserId = assignmentByStage.get(stage.id)?.userId;
      writes.deleteMut.mutate({ id: assignmentId, expectedUserId });
    },
  };
}

function StageGrid(props: StageGridProps) {
  const { projectId, stages, leads, writes } = props;
  const assignmentByStage = new Map(props.assignments.map((a) => [a.stageId, a]));
  const binding = { projectId, assignmentByStage, writes };
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {stages.map((stage) => (
        <StageCell
          key={stage.id}
          stage={stage}
          assignment={assignmentByStage.get(stage.id)}
          projectId={projectId}
          projectName={props.projectName}
          leads={leads}
          disabled={writes.saveMut.isPending || writes.deleteMut.isPending}
          {...assignmentHandlers(binding, stage)}
        />
      ))}
      <StageAssignmentRefusal
        writes={writes}
        stages={stages}
        leads={leads}
        assignmentByStage={assignmentByStage}
      />
    </div>
  );
}

function StaleStages({ stale, refetch }: Readonly<Pick<StageData, "stale" | "refetch">>) {
  if (!stale) return null;
  return (
    <StaleDataNotice updatedAt={stale.updatedAt} retrying={stale.retrying} onRetry={refetch} />
  );
}

function StageContent({
  data,
  writes,
  projectId,
  projectName,
}: {
  readonly data: StageData;
  readonly writes: StageWrites;
  readonly projectId: string;
  readonly projectName: string;
}) {
  const t = useTranslations("adminCore");
  return (
    <>
      <StaleStages {...data} />
      {data.stages.length === 0 ? (
        <StageEditorNotice tone="muted">{t("products.stages.empty")}</StageEditorNotice>
      ) : (
        <StageGrid
          projectId={projectId}
          projectName={projectName}
          stages={data.stages}
          assignments={data.assignments}
          leads={data.filteredLeads}
          writes={writes}
        />
      )}
    </>
  );
}

export function StageAssignmentEditor({
  projectId,
  projectName,
  leads,
}: StageAssignmentEditorProps): JSX.Element {
  const t = useTranslations("adminCore");
  const data = useStageAssignmentData(projectId, leads);
  const writes = useStageAssignmentMutations();

  if (data.isLoading) {
    const label = t("products.stages.loadingAria", { project: projectName });
    return <AdminTabSkeleton variant="form" label={label} />;
  }
  if (data.isError) {
    return <AdminQueryIssue description={t("products.stages.loadError")} onRetry={data.refetch} />;
  }
  return (
    <StageContent data={data} writes={writes} projectId={projectId} projectName={projectName} />
  );
}

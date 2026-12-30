import {
  type AuthorReportSectionReadModel,
  authorReportSectionReadModelSchema,
  deriveProductStatus,
  deriveUnstagedStatus,
  type IncompleteDraftSaveInput,
  type ReportSectionStatus,
  type SubmitSectionInput,
  type TrafficLightStatus,
} from "@weeklyreport/shared";

type SectionWritePayload = IncompleteDraftSaveInput | SubmitSectionInput;
type SectionProject = AuthorReportSectionReadModel["projects"][number];

// A stage is identified by (project, stage): the same stage id can be owned on
// more than one project, so neither half alone is a key.
function stageKey(projectId: string, stageId: string): string {
  return `${projectId}::${stageId}`;
}

// The write schema tolerates a missing stageNames key on activity-parented
// records while read models always expose the array ("activity rows use []").
// Normalize here so a schema-valid write never crashes the read-model parse.
function withStageNames<T extends { stageNames?: readonly string[] | undefined }>(
  record: T,
): T & { stageNames: readonly string[] } {
  return { ...record, stageNames: record.stageNames ?? [] };
}

// Fold the client's stage-status slice onto the author's owned stages. A stage
// the payload omits keeps whatever status the section row already carries, and
// an entry whose status field is absent does too — only an explicit null (or a
// value) writes through, so a draft never silently clears a persisted status.
function applyStageStatuses(
  project: SectionProject,
  stageStatusByKey: ReadonlyMap<string, TrafficLightStatus | null | undefined>,
): SectionProject {
  return {
    ...project,
    ownedStages: project.ownedStages.map((stage) => {
      const key = stageKey(project.projectId, stage.stageId);
      if (!stageStatusByKey.has(key)) return stage;
      const status = stageStatusByKey.get(key);
      return status === undefined ? stage : { ...stage, status };
    }),
  };
}

// A risk can change the displayed signal without changing the author's answer.
function mergeUnstagedProject(
  project: SectionProject,
  sent: SectionWritePayload["projectStatuses"][number] | undefined,
  risks: SectionWritePayload["risks"],
): SectionProject {
  const previous =
    project.reportedStatus === undefined ? project.trafficLight : project.reportedStatus;
  const reportedStatus = sent?.status ?? previous;
  const { derivedStatus, alarmFloor } = deriveUnstagedStatus(
    reportedStatus,
    risks.filter((risk) => risk.projectId === project.projectId),
  );
  return {
    ...project,
    reportedStatus,
    trafficLight: derivedStatus,
    alarmFloor,
    ...(sent?.titleOverride === undefined ? {} : { titleOverride: sent.titleOverride }),
    ...(sent?.note === undefined ? {} : { note: sent.note }),
  };
}

// The stored product status is what the status rule gives for the merged stages
// and risks. The client's per-project status counts only for a product without
// own stages, so it cannot carry an alarm past the removal of its risk.
function withDerivedTrafficLight(
  project: SectionProject,
  input: Pick<SectionWritePayload, "projectStatuses" | "risks">,
): SectionProject {
  const sent = input.projectStatuses.find((status) => status.projectId === project.projectId);
  if (project.ownedStages.length === 0 && project.stageSet.length === 0) {
    return mergeUnstagedProject(project, sent, input.risks);
  }
  return {
    ...project,
    trafficLight: deriveProductStatus(
      { ...project, trafficLight: sent?.status ?? null },
      input.risks,
    ).status,
  };
}

function mergeProjects(
  projects: readonly SectionProject[],
  input: Pick<SectionWritePayload, "stageStatuses" | "projectStatuses" | "risks">,
): SectionProject[] {
  const stageStatusByKey = new Map(
    input.stageStatuses.map((status) => [
      stageKey(status.projectId, status.stageId),
      status.status,
    ]),
  );
  return projects
    .map((project) => applyStageStatuses(project, stageStatusByKey))
    .map((project) => withDerivedTrafficLight(project, input));
}

// Fold the client's activity-status slice onto the SEEDED server-side set.
// The seeded rows are the identity source — an entry the payload omits keeps
// its current status, and an id outside the seeded set never enters the
// merged model (the write guard has already rejected it).
function mergeActivities(
  activities: AuthorReportSectionReadModel["activities"],
  activityStatuses: SectionWritePayload["activityStatuses"],
) {
  const activityStatusById = new Map(activityStatuses.map((status) => [status.activityId, status]));
  return activities.map((activity) => {
    const written = activityStatusById.get(activity.activityId);
    if (!written) return activity;
    return {
      ...activity,
      ...(written.status === undefined ? {} : { status: written.status }),
      ...(written.titleOverride === undefined ? {} : { titleOverride: written.titleOverride }),
      ...(written.note === undefined ? {} : { note: written.note }),
    };
  });
}

interface SectionMergeStamp {
  readonly nextStatus: ReportSectionStatus;
  // Pending submit uses the request timestamp; persistence replaces it with
  // the authoritative time under the Report lock. Draft keeps its timestamp.
  readonly now: Date;
}

// The merged model is the author's: a draft may carry risks and decisions with
// missing details. A caller that must not persist one (submission) parses the
// result with the complete read model.
export function mergeSection(
  section: AuthorReportSectionReadModel,
  input: SectionWritePayload,
  { nextStatus, now }: SectionMergeStamp,
): AuthorReportSectionReadModel {
  return authorReportSectionReadModelSchema.parse({
    ...section,
    status: nextStatus,
    submittedAt: nextStatus === "submitted" ? now : section.submittedAt,
    projects: mergeProjects(section.projects, input),
    items: input.items.map(withStageNames),
    risks: input.risks.map(withStageNames),
    decisions: input.decisions.map((decision) => ({
      ...withStageNames(decision),
      // The lead form owner input is read-only and represents the section owner.
      // Persisting a stale display name here makes the lead's own rows look
      // foreign and disables edit/delete in the UI.
      owner: section.authorName,
    })),
    activities: mergeActivities(section.activities, input.activityStatuses),
  });
}

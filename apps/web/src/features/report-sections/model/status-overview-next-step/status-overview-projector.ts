import type { ReportSectionReadModel } from "@weeklyreport/shared";
import {
  activityStatusIn,
  activityUnbackedMark,
  deriveStageStatus,
  productStatusIn,
  stageStatusIn,
  trafficLightToCanonical,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { activityDisplayTitle } from "../../../../shared/lib/activity/activity-display";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { hasCompleteRiskDetails } from "../alarms/risk-completeness";
import { isUnstagedProject } from "../stage-ownership/stage-ownership";
import {
  buildStatusOverviewColumns,
  statusOverviewItemParent,
} from "../stage-ownership/status-overview-items";
import type {
  StatusOverviewProjectionSource,
  StatusOverviewSection,
  StatusOverviewStage,
  StatusOverviewUnit,
  StatusOverviewUnitKind,
} from "./status-overview";

type SectionProject = ReportSectionReadModel["projects"][number];
type SectionActivity = ReportSectionReadModel["activities"][number];

function projectStages(
  section: StatusOverviewSection,
  project: SectionProject,
): readonly StatusOverviewStage[] {
  return project.ownedStages.map((stage) => {
    const coveringRisks = section.risks.filter(
      (risk) =>
        risk.projectId === project.projectId &&
        risk.risk.trim().length > 0 &&
        hasCompleteRiskDetails(risk) &&
        risk.stageNames.includes(stage.stageName),
    );
    return {
      name: stage.stageName,
      status: trafficLightToCanonical(stageStatusIn(stage, coveringRisks)),
    };
  });
}

function collectParentIds(
  sections: readonly StatusOverviewSection[],
  kind: StatusOverviewUnitKind,
): readonly string[] {
  return sections.flatMap((section) =>
    section.items.flatMap((item) => {
      const parent = statusOverviewItemParent(item);
      return parent?.kind === kind ? [parent.id] : [];
    }),
  );
}

function orderedUnitIds(
  section: StatusOverviewSection,
  kind: StatusOverviewUnitKind,
): readonly string[] {
  if (kind === "product") return section.projects.map((project) => project.projectId);
  return section.activities.map((activity) => activity.activityId);
}

export function collectOrderedStatusOverviewUnitIds(
  current: StatusOverviewSection,
  previous: StatusOverviewSection | null,
  kind: StatusOverviewUnitKind,
): readonly string[] {
  const currentIds = orderedUnitIds(current, kind);
  const previousIds = previous ? orderedUnitIds(previous, kind) : [];
  const sections = previous ? [current, previous] : [current];
  return [...new Set([...currentIds, ...previousIds, ...collectParentIds(sections, kind)])];
}

function productName(
  id: string,
  sections: readonly StatusOverviewSection[],
  t: ReturnType<typeof createTranslatorFor>,
): string {
  for (const section of sections) {
    const project = section.projects.find((entry) => entry.projectId === id);
    if (project) return project.catalogName ?? project.projectName;
    const referenced = section.referencedProjects.find((entry) => entry.projectId === id);
    if (referenced) return referenced.projectName;
  }
  return t("ov.hp");
}

interface ComparedSections {
  readonly current: StatusOverviewSection;
  readonly previous: StatusOverviewSection | null;
}

function productRollup(project: SectionProject | undefined, source: StatusOverviewSection | null) {
  if (!project || !source) return { status: null, unbackedMark: null, stages: [] };
  const { status, unbackedMark } = productStatusIn(source, project);
  return { status, unbackedMark, stages: projectStages(source, project) };
}

type UnitPresentation = Pick<
  StatusOverviewUnit,
  | "name"
  | "historical"
  | "status"
  | "unbackedMark"
  | "stages"
  | "linkedProducts"
  | "activityFields"
  | "unstaged"
>;

function projectLabels(
  project: SectionProject | undefined,
  catalogueName: string,
  unstaged: boolean,
) {
  return {
    name: activityDisplayTitle({
      activityName: catalogueName,
      titleOverride: project?.titleOverride,
    }),
    ...(unstaged && { unstaged: true }),
    ...(project &&
      (unstaged || Boolean(project.titleOverride ?? project.note)) && {
        activityFields: {
          titleOverride: project.titleOverride ?? null,
          description: project.note ?? null,
          catalogueName,
        },
      }),
    linkedProducts: [...new Set(project?.linkedProducts?.map((link) => link.productName) ?? [])],
  };
}

function buildProductPresentation(
  id: string,
  { current, previous }: ComparedSections,
  t: ReturnType<typeof createTranslatorFor>,
): UnitPresentation {
  const currentProject = current.projects.find((entry) => entry.projectId === id);
  const previousProject = previous?.projects.find((entry) => entry.projectId === id);
  const project = currentProject ?? previousProject;
  const rollup = productRollup(project, currentProject ? current : previous);
  const catalogueName = productName(id, previous ? [current, previous] : [current], t);
  const unstaged = isUnstagedProject(current.projects, id);
  return {
    ...projectLabels(project, catalogueName, unstaged),
    historical: currentProject == null,
    status: trafficLightToCanonical(rollup.status),
    unbackedMark: rollup.unbackedMark,
    stages: rollup.stages,
  };
}

// The saved signal can still include a risk just removed from the local draft.
function liveActivity(activity: SectionActivity, section: StatusOverviewSection) {
  const risks = section.risks.filter(
    (risk) =>
      risk.activityId === activity.activityId && risk.risk.trim() && hasCompleteRiskDetails(risk),
  );
  return { ...activity, derivedStatus: deriveStageStatus(activity.status, risks) };
}

function buildActivityPresentation(
  id: string,
  { current, previous, editable }: ComparedSections & { readonly editable: boolean },
  t: ReturnType<typeof createTranslatorFor>,
): UnitPresentation {
  const currentActivity = current.activities.find((entry) => entry.activityId === id);
  const previousActivity = previous?.activities.find((entry) => entry.activityId === id);
  const activity =
    editable && currentActivity
      ? liveActivity(currentActivity, current)
      : (currentActivity ?? previousActivity);
  return {
    name: activity ? activityDisplayTitle(activity) : t("ov.ha"),
    historical: currentActivity == null,
    status: trafficLightToCanonical(activity && activityStatusIn(activity)),
    unbackedMark: activity ? activityUnbackedMark(activity) : null,
    stages: [],
    linkedProducts: [
      ...new Set(activity?.linkedProducts.map((product) => product.productName) ?? []),
    ],
    activityFields: {
      titleOverride: activity?.titleOverride ?? null,
      description: activity?.note ?? null,
      catalogueName: activity?.activityName ?? t("ov.ha"),
    },
  };
}

interface RecordScope {
  readonly kind: StatusOverviewUnitKind;
  readonly id: string;
  readonly t: ReturnType<typeof createTranslatorFor<"leadOverview">>;
}

function riskRecords(
  section: StatusOverviewSection,
  { kind, id, t }: RecordScope,
  locale: AppLocale,
) {
  return section.risks
    .filter((row) => (kind === "product" ? row.projectId : row.activityId) === id)
    .map((risk, index) => ({
      key: `risk:${risk.stableId ?? risk.id ?? index}`,
      recordId: risk.id,
      stableId: risk.stableId,
      kind: "risk" as const,
      severity: risk.severity,
      text: risk.risk,
      details: [
        [t("sh.i"), risk.impact],
        [t("sh.m"), risk.mitigation],
        [t("sh.sv"), statusLabel(risk.severity, "screen", locale)],
      ] as const,
    }));
}

function decisionRecords(section: StatusOverviewSection, { kind, id, t }: RecordScope) {
  return (section.decisions ?? [])
    .filter((row) => (kind === "product" ? row.productId : row.activityId) === id)
    .map((decision, index) => ({
      key: `decision:${decision.stableId ?? decision.id ?? index}`,
      recordId: decision.id,
      stableId: decision.stableId,
      kind: "decision" as const,
      text: decision.text,
      details: [
        [t("sh.i"), decision.impact],
        [t("sh.o"), decision.owner],
      ] as const,
    }));
}

interface BuildStatusOverviewUnitOptions {
  readonly input: StatusOverviewProjectionSource;
  readonly previous: StatusOverviewSection | null;
}

export function buildStatusOverviewUnit(
  kind: StatusOverviewUnitKind,
  id: string,
  { input, previous }: BuildStatusOverviewUnitOptions,
): StatusOverviewUnit {
  const locale: AppLocale = input.locale ?? "en";
  const t = createTranslatorFor(locale, "leadOverview");
  const sections = {
    current: input.currentSection,
    previous,
    editable: input.currentItemsEditable,
  };
  const presentation =
    kind === "product"
      ? buildProductPresentation(id, sections, t)
      : buildActivityPresentation(id, sections, t);
  return {
    key: `${kind}:${id}`,
    id,
    kind,
    ...presentation,
    records: [
      ...riskRecords(input.currentSection, { kind, id, t }, locale),
      ...decisionRecords(input.currentSection, { kind, id, t }),
    ],
    columns: buildStatusOverviewColumns({ kind, id }, input, previous),
  };
}

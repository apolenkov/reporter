import { createTranslatorFor } from "../../../../i18n/translate";

// Structural minimum for the content check: both the mapper's
// `WeeklyProductReport` and the presentation `ProductReport` satisfy it.
export interface ReportContentSummary {
  readonly hasOwnRedProductSignal?: boolean;
  readonly needsAttention?: string | undefined;
  readonly currentWeek: readonly unknown[];
  readonly nextWeek: readonly unknown[];
  readonly risks: readonly unknown[];
  readonly decisions: readonly unknown[];
  readonly priorities: readonly unknown[];
}

// Single source for accordion visibility, focused-product selection, and
// per-lead grouping so those views cannot diverge on what "has content" means.
export function reportHasContent(report: ReportContentSummary): boolean {
  return (
    report.hasOwnRedProductSignal === true ||
    (report.needsAttention?.trim().length ?? 0) > 0 ||
    report.currentWeek.length > 0 ||
    report.nextWeek.length > 0 ||
    report.risks.length > 0 ||
    report.decisions.length > 0 ||
    report.priorities.length > 0
  );
}

type LeadHeaderTranslator = ReturnType<typeof createTranslatorFor<"leadHeader">>;

function trafficLightIssueLabel(message: string, t: LeadHeaderTranslator): string {
  const project = /^Project (.+) must have a traffic light status\.$/u.exec(message);
  if (project?.[1] !== undefined)
    return t("readiness.projectNeedsTrafficLight", { name: project[1] });
  const activity = /^Activity (.+) must have a traffic light status\.$/u.exec(message);
  if (activity?.[1] !== undefined) {
    return t("readiness.activityNeedsTrafficLight", { name: activity[1] });
  }
  const stage = /^Stage (.+) of project (.+) must have a traffic light status\.$/u.exec(message);
  if (stage?.[1] !== undefined && stage[2] !== undefined) {
    return t("readiness.stageNeedsTrafficLight", { stage: stage[1], project: stage[2] });
  }
  return message;
}

export function validationIssueLabel(
  issue: { readonly code: string; readonly message: string },
  projectName: string | undefined,
  t: LeadHeaderTranslator,
): string {
  if (issue.code === "MISSING_CURRENT_ITEM") {
    return t("readiness.projectNeedsCurrentItem", {
      name: projectName ?? t("readiness.unnamedProduct"),
    });
  }
  if (issue.code === "MISSING_TRAFFIC_LIGHT") return trafficLightIssueLabel(issue.message, t);
  if (issue.code === "SECTION_ALREADY_SUBMITTED") return t("readiness.alreadySubmitted");
  return issue.message;
}

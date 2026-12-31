import {
  type AuthorReportSectionReadModel,
  isCompleteDecision,
  isCompleteRisk,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

import { hasCompleteRiskDetails } from "./alarms/risk-completeness";
import { DEFAULT_SUBMIT_STATUS } from "./lead-form-2/lead-submit-payload";

/**
 * The author's section in the shape the form edits. A detail the author has
 * not written yet arrives as null and becomes an empty field, so an unfinished
 * risk or decision is an ordinary row with blanks; the draft payload turns the
 * blanks back into null when it saves.
 */
export function formSectionOf(section: AuthorReportSectionReadModel): ReportSectionReadModel {
  return {
    ...section,
    risks: section.risks.map((risk) => ({
      ...risk,
      impact: risk.impact ?? "",
      mitigation: risk.mitigation ?? "",
    })),
    decisions: section.decisions.map((decision) => ({
      ...decision,
      impact: decision.impact ?? "",
    })),
  };
}

/**
 * The same section without its unfinished risks and decisions: what a slide
 * or any other finished view of the report may show.
 */
export function finishedSectionOf(section: AuthorReportSectionReadModel): ReportSectionReadModel {
  return {
    ...section,
    // A section may already be in editor form (blank strings instead of null).
    risks: section.risks.filter(isCompleteRisk).filter(hasCompleteRiskDetails),
    decisions: section.decisions
      .filter(isCompleteDecision)
      .filter((row) => row.impact.trim() !== ""),
  };
}

/** Predict the author's own submission for slides only. Leave the query and editor untouched. */
export function leadSlidePreview(
  section: ReportSectionReadModel,
  viewerId: string | null,
): ReportSectionReadModel {
  if (
    section.authorId !== viewerId ||
    section.status !== "draft" ||
    section.submittedAt !== null ||
    section.statusesFrozen
  )
    return section;

  // The slide model applies complete risk floors after this step, just as it does on submission.
  return {
    ...section,
    projects: section.projects.map((project) => ({
      ...project,
      trafficLight: project.trafficLight ?? DEFAULT_SUBMIT_STATUS,
      ownedStages: project.ownedStages.map((stage) => ({
        ...stage,
        status: DEFAULT_SUBMIT_STATUS,
      })),
    })),
    activities: section.activities.map((activity) => ({
      ...activity,
      status: DEFAULT_SUBMIT_STATUS,
    })),
  };
}

/** A by-period read with its section in the shape the form edits. */
export function withFormSection<T extends { readonly section: AuthorReportSectionReadModel }>(
  read: T,
): Omit<T, "section"> & { readonly section: ReportSectionReadModel } {
  return { ...read, section: formSectionOf(read.section) };
}

/**
 * A by-period read for the slides: `section` is what a slide may show, and
 * `editableSection` keeps the unfinished records so an inline save sends
 * them back unchanged.
 */
export function withSlideSections<T extends { readonly section: AuthorReportSectionReadModel }>(
  read: T,
): Omit<T, "section"> & {
  readonly section: ReportSectionReadModel;
  readonly editableSection: ReportSectionReadModel;
} {
  return {
    ...read,
    section: finishedSectionOf(read.section),
    editableSection: formSectionOf(read.section),
  };
}

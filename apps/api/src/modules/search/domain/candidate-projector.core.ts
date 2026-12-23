import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type {
  CandidateContext,
  CandidateIdentity,
  ReportOccurrence,
  SearchCandidate,
  SectionScope,
} from "./period-source-selection/report-retrieval.types.js";

type ProductSubject = Readonly<{
  kind: "product";
  id: string;
  name: string;
}>;
type ActivitySubject = Readonly<{
  kind: "activity";
  id: string;
  name: string;
}>;
export type Subject = ProductSubject | ActivitySubject;

export class CandidateProjectionAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CandidateProjectionAccessError";
  }
}

const productNames = (section: ReportSectionReadModel): ReadonlyMap<string, string> =>
  new Map([
    ...section.referencedProjects.map(
      (project) => [project.projectId, project.projectName] as const,
    ),
    ...section.projects.map((project) => [project.projectId, project.projectName] as const),
  ]);

const activityNames = (section: ReportSectionReadModel): ReadonlyMap<string, string> =>
  new Map(
    section.activities.map((activity) => [activity.activityId, activity.activityName] as const),
  );

interface CandidatePlacement {
  readonly subject: Subject;
  readonly stageIds: readonly string[];
}

export const candidateContext = (
  occurrence: ReportOccurrence,
  section: ReportSectionReadModel,
  { subject, stageIds }: CandidatePlacement,
): CandidateContext => ({
  reportId: occurrence.reportId,
  periodId: occurrence.periodId,
  periodLabel: occurrence.periodLabel,
  periodStart: occurrence.periodStart,
  source: occurrence.source,
  sectionId: section.reportSectionId,
  authorId: section.authorId,
  authorName: section.authorName,
  subject,
  stageIds,
  linkedProductIds:
    subject.kind === "activity"
      ? (section.activities
          .find((activity) => activity.activityId === subject.id)
          ?.linkedProducts.map((product) => product.productId) ?? [])
      : [],
});

interface CandidateRecordRef {
  readonly kind: SearchCandidate["kind"];
  readonly recordId: string;
  readonly lineageId?: string | undefined;
}

export const candidateIdentity = (
  occurrence: ReportOccurrence,
  section: ReportSectionReadModel,
  { kind, recordId, lineageId }: CandidateRecordRef,
): CandidateIdentity => ({
  occurrenceId: `${occurrence.reportId}:${section.reportSectionId}:${kind}:${recordId}`,
  recordId,
  lineageId: lineageId ?? null,
});

const activitySubject = (section: ReportSectionReadModel, activityId: string): Subject | null => {
  const name = activityNames(section).get(activityId);
  return name ? { kind: "activity", id: activityId, name } : null;
};

const productSubject = (section: ReportSectionReadModel, productId: string): Subject | null => {
  const name = productNames(section).get(productId);
  return name ? { kind: "product", id: productId, name } : null;
};

export const recordSubject = (
  section: ReportSectionReadModel,
  record: Readonly<{
    projectId?: string | null | undefined;
    productId?: string | null | undefined;
    activityId?: string | null | undefined;
  }>,
): Subject | null => {
  if (record.activityId != null) return activitySubject(section, record.activityId);
  const productId = record.projectId ?? record.productId;
  return productId != null ? productSubject(section, productId) : null;
};

const hasPrivateForeignFields = (section: ReportSectionReadModel): boolean =>
  section.activities.length > 0 ||
  section.reviews.length > 0 ||
  section.items.some((item) => "comments" in item || "pausedReason" in item) ||
  section.risks.some((risk) => "comments" in risk) ||
  section.decisions.some((decision) => "comments" in decision);

const foreignSectionIsFiltered = (section: ReportSectionReadModel): boolean => {
  const productIds = new Set([
    ...section.projects.map((project) => project.projectId),
    ...section.referencedProjects.map((project) => project.projectId),
  ]);
  const hasUnscopedRecord = [
    ...section.items.map((item) => item.projectId),
    ...section.risks.map((risk) => risk.projectId),
    ...section.decisions.map((decision) => decision.productId),
  ].some((productId) => productId == null || !productIds.has(productId));
  return !hasPrivateForeignFields(section) && !hasUnscopedRecord;
};

export const assertProjectableScope = (occurrence: ReportOccurrence, scope: SectionScope): void => {
  const section = scope.section;
  if (
    occurrence.reportId !== scope.reportId ||
    section.reportId !== scope.reportId ||
    section.reportSectionId !== scope.sectionId ||
    section.authorId !== scope.authorId
  ) {
    throw new CandidateProjectionAccessError(
      "Candidate scope does not match its report occurrence.",
    );
  }
  if (scope.visibility === "shared_products" && !foreignSectionIsFiltered(section)) {
    throw new CandidateProjectionAccessError(
      "Foreign candidate scope must use the shared-product lens.",
    );
  }
};

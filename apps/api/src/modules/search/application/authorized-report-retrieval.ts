import { filterSectionToSharedProducts } from "../../report-sections/index.js";
import { uniqueStrings } from "../domain/decision-classification/entity-resolver.catalog.js";
import type {
  ReportOccurrence,
  SectionScope,
} from "../domain/period-source-selection/report-retrieval.types.js";
import type { ReportSearchAccessRepository } from "./report-assistant-2/report-search.repository.js";

export type AuthorizedReportRetrieval = Readonly<{
  occurrences: readonly ReportOccurrence[];
  sectionScopes: readonly SectionScope[];
}>;

type AuthorizationSnapshot = Awaited<
  ReturnType<ReportSearchAccessRepository["getAuthorizationSnapshot"]>
>;

interface ProvenReportAccess {
  readonly actorId: string;
  readonly reportIds: ReadonlySet<string>;
  readonly sharedProducts: ReadonlyMap<string, ReadonlySet<string>>;
}

const foreignAuthorIds = (
  actorId: string,
  occurrences: readonly ReportOccurrence[],
): readonly string[] =>
  uniqueStrings(
    occurrences.flatMap((occurrence) =>
      occurrence.sections
        .filter((section) => section.authorId !== actorId)
        .map((section) => section.authorId),
    ),
  );

const provenReportAccess = (
  actorId: string,
  occurrences: readonly ReportOccurrence[],
  snapshot: AuthorizationSnapshot,
): ProvenReportAccess => {
  const reportIds = new Set(snapshot.ownSectionReportIds);
  const accessibleOccurrences = occurrences.filter((occurrence) =>
    reportIds.has(occurrence.reportId),
  );
  const sharedProducts = new Map(
    foreignAuthorIds(actorId, accessibleOccurrences).map(
      (authorId) =>
        [authorId, new Set(snapshot.sharedProductIdsByAuthor.get(authorId) ?? [])] as const,
    ),
  );
  return { actorId, reportIds, sharedProducts };
};

const authorizedSection = (
  occurrence: ReportOccurrence,
  section: ReportOccurrence["sections"][number],
  { actorId, sharedProducts }: ProvenReportAccess,
): SectionScope | null => {
  if (section.authorId === actorId) {
    return {
      reportId: occurrence.reportId,
      sectionId: section.reportSectionId,
      authorId: section.authorId,
      visibility: "own",
      section,
    };
  }

  const productIds = sharedProducts.get(section.authorId);
  if (!productIds || productIds.size === 0) return null;

  return {
    reportId: occurrence.reportId,
    sectionId: section.reportSectionId,
    authorId: section.authorId,
    visibility: "shared_products",
    sharedProductIds: [...productIds],
    section: filterSectionToSharedProducts(section, productIds),
  };
};

const authorizedOccurrence = (
  occurrence: ReportOccurrence,
  access: ProvenReportAccess,
): Readonly<{
  occurrence: ReportOccurrence;
  scopes: readonly SectionScope[];
}> | null => {
  if (!access.reportIds.has(occurrence.reportId)) return null;

  const scopes = occurrence.sections.flatMap((section) => {
    const scope = authorizedSection(occurrence, section, access);
    return scope ? [scope] : [];
  });
  return scopes.length > 0
    ? {
        occurrence: {
          ...occurrence,
          sections: scopes.map(({ section }) => section),
        },
        scopes,
      }
    : null;
};

/**
 * Prove Lead report access before constructing any foreign section scope.
 * Foreign sections receive the existing shared-product lens in this function,
 * so CandidateProjector never sees an unfiltered foreign read model.
 */
export async function authorizeReportOccurrences(
  repository: ReportSearchAccessRepository,
  actorId: string,
  occurrences: readonly ReportOccurrence[],
): Promise<AuthorizedReportRetrieval> {
  const reportIds = uniqueStrings(occurrences.map((occurrence) => occurrence.reportId));
  const candidateForeignAuthorIds = foreignAuthorIds(actorId, occurrences);
  const atomicSnapshot = await repository.getAuthorizationSnapshot(
    actorId,
    reportIds,
    candidateForeignAuthorIds,
  );
  const access = provenReportAccess(actorId, occurrences, atomicSnapshot);
  const authorized = occurrences.flatMap((occurrence) => {
    const result = authorizedOccurrence(occurrence, access);
    return result ? [result] : [];
  });

  return {
    occurrences: authorized.map(({ occurrence }) => occurrence),
    sectionScopes: authorized.flatMap(({ scopes }) => scopes),
  };
}

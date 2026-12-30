import {
  type RecordOmission,
  summarizeRecordOmissions,
} from "../report-sections/record-omission-disclosure/record-omission.schema.js";
import {
  type PublishedReportSnapshot,
  publishedReportSnapshotSchema,
} from "./report/report.schema.js";

/** Immutable authorization scope row derived from a published report snapshot. */
interface PublishedSectionScopeProjection {
  readonly reportId: string;
  readonly reportSectionId: string;
  readonly authorId: string;
  readonly groupId: string;
  /** Both null for a section frozen before omissions were counted. */
  readonly omittedRisks: number | null;
  readonly omittedDecisions: number | null;
}

/** Immutable full-text search row derived from a published report snapshot. */
interface PublishedSearchDocumentProjection {
  readonly reportId: string;
  readonly reportSectionId: string;
  readonly recordType: "item" | "risk" | "decision";
  readonly recordId: string;
  readonly stableId: string;
  readonly groupId: string;
  readonly projectId: string | null;
  readonly title: string;
  readonly searchText: string;
  readonly createdAt: Date;
}

/** The complete immutable projection set persisted for a published report. */
interface PublishedProjections {
  readonly sectionScopes: readonly PublishedSectionScopeProjection[];
  readonly searchDocuments: readonly PublishedSearchDocumentProjection[];
}

function projectionFailure(reportId: string, detail: string): never {
  throw new Error(`Published snapshot integrity failure for report ${reportId}: ${detail}`);
}

type SnapshotSection = PublishedReportSnapshot["sections"][number];

type SectionDocumentScope = Pick<
  PublishedSearchDocumentProjection,
  "reportId" | "reportSectionId" | "groupId" | "createdAt"
>;

function itemDocument(
  scope: SectionDocumentScope,
  item: SnapshotSection["items"][number],
): PublishedSearchDocumentProjection {
  return {
    ...scope,
    recordType: "item",
    recordId: item.id,
    stableId: item.stableId,
    projectId: item.projectId ?? null,
    title: item.text,
    searchText: item.text,
  };
}

function riskDocument(
  scope: SectionDocumentScope,
  risk: SnapshotSection["risks"][number],
): PublishedSearchDocumentProjection {
  return {
    ...scope,
    recordType: "risk",
    recordId: risk.id,
    stableId: risk.stableId,
    projectId: risk.projectId ?? null,
    title: risk.risk,
    searchText: `${risk.risk} — ${risk.impact} — ${risk.mitigation}`,
  };
}

function decisionDocument(
  scope: SectionDocumentScope,
  decision: SnapshotSection["decisions"][number],
): PublishedSearchDocumentProjection {
  return {
    ...scope,
    recordType: "decision",
    recordId: decision.id,
    stableId: decision.stableId,
    projectId: decision.productId ?? null,
    title: decision.text,
    searchText: decision.text,
  };
}

function documentsForSection(
  snapshot: PublishedReportSnapshot,
  section: SnapshotSection,
): readonly PublishedSearchDocumentProjection[] {
  const scope = {
    reportId: snapshot.reportId,
    reportSectionId: section.reportSectionId,
    groupId: section.groupId,
    createdAt: snapshot.publishedAt,
  };

  return [
    ...section.items.map((item) => itemDocument(scope, item)),
    ...section.risks.map((risk) => riskDocument(scope, risk)),
    ...section.decisions.map((decision) => decisionDocument(scope, decision)),
  ];
}

// A section without omission metadata is "unknown", never "nothing omitted".
function omittedTotals(
  recordOmission: RecordOmission | undefined,
): Pick<PublishedSectionScopeProjection, "omittedRisks" | "omittedDecisions"> {
  if (recordOmission === undefined) {
    return { omittedRisks: null, omittedDecisions: null };
  }
  const { risks, decisions } = summarizeRecordOmissions([recordOmission]);
  return { omittedRisks: risks, omittedDecisions: decisions };
}

/** Derives immutable authorization and full-text rows from one parsed snapshot. */
export function buildPublishedProjections(snapshot: PublishedReportSnapshot): PublishedProjections {
  // Re-run the canonical schema here because this function is also a public
  // boundary for restored JSON and callers may have bypassed its TypeScript
  // type. Identity validation must not drift from snapshot persistence.
  const parsedSnapshot = publishedReportSnapshotSchema.parse(snapshot);
  parsedSnapshot.sections.forEach((section) => {
    if (section.reportId !== parsedSnapshot.reportId) {
      projectionFailure(
        parsedSnapshot.reportId,
        `section ${section.reportSectionId} belongs to report ${section.reportId}.`,
      );
    }
  });
  const searchDocuments = parsedSnapshot.sections.flatMap((section) =>
    documentsForSection(parsedSnapshot, section),
  );

  return {
    sectionScopes: parsedSnapshot.sections.map((section) => ({
      reportId: parsedSnapshot.reportId,
      reportSectionId: section.reportSectionId,
      authorId: section.authorId,
      groupId: section.groupId,
      ...omittedTotals(section.recordOmission),
    })),
    searchDocuments,
  };
}

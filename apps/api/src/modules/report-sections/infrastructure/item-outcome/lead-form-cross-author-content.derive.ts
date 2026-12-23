import {
  type DbRole,
  deriveStageStatus,
  isCompleteDecision,
  isCompleteRisk,
  itemWorkflowStatusSchema,
  riskSeveritySchema,
} from "@weeklyreport/shared";

import type { CrossAuthorSectionRow } from "../../domain/lead-form-shared";
import { indexNonNullStageStatuses } from "../lead-form/non-null-stage-status-index.derive.js";
import { foreignCoveringRisks, type StageTrafficStatus } from "./lead-form-cross-author.derive.js";

// A co-owner's stage assignment on a shared, non-archived product.
interface CrossAuthorStageAssignment {
  readonly projectId: string;
  readonly stageId: string;
  readonly stageName: string;
}

// Per-author scoping entry for the content read.
interface CrossAuthorEntry {
  readonly authorId: string;
  readonly authorName: string;
  readonly authorRole: DbRole;
  readonly sharedProjectIds: ReadonlySet<string>;
  readonly stageAssignments: readonly CrossAuthorStageAssignment[];
}

// Row of foreign stage assignments the content read groups over.
interface ForeignContentAssignmentRow {
  readonly projectId: string;
  readonly stageId: string;
  readonly stage: { name: string };
  readonly user: { id: string; name: string; role: DbRole };
}

function describeCrossAuthor(
  user: ForeignContentAssignmentRow["user"],
  rows: readonly ForeignContentAssignmentRow[],
): CrossAuthorEntry {
  return {
    authorId: user.id,
    authorName: user.name,
    authorRole: user.role,
    sharedProjectIds: new Set(rows.map((r) => r.projectId)),
    stageAssignments: rows.map((r) => ({
      projectId: r.projectId,
      stageId: r.stageId,
      stageName: r.stage.name,
    })),
  };
}

// `coOwnsShared` is the authorization signal: `others` only ever holds stage
// assignments on shared, non-archived products, so a non-empty grouping means
// the caller co-owns at least one.
export function groupCrossAuthorAuthors(others: readonly ForeignContentAssignmentRow[]): {
  authorEntries: Map<string, CrossAuthorEntry>;
  coOwnsShared: boolean;
  otherUserIds: string[];
} {
  const authorEntries = new Map<string, CrossAuthorEntry>(
    [...Map.groupBy(others, (row) => row.user.id)].flatMap(([userId, rows]) => {
      const [head] = rows;
      return head ? [[userId, describeCrossAuthor(head.user, rows)] as const] : [];
    }),
  );

  return {
    authorEntries,
    coOwnsShared: authorEntries.size > 0,
    otherUserIds: [...authorEntries.keys()],
  };
}

// Foreign section shape for the full-content cross-author read.
interface ForeignContentSection {
  readonly authorId: string;
  readonly items: readonly {
    id: string;
    projectId: string | null;
    type: string;
    text: string;
    tag: string;
    workflowStatus: string;
    carriedOver: boolean;
    priorityRank: number | null;
    stageNames: string[];
  }[];
  readonly risks: readonly {
    id: string;
    projectId: string | null;
    risk: string;
    impact: string | null;
    mitigation: string | null;
    severity: string;
    stageNames: string[];
  }[];
  readonly decisions: readonly {
    id: string;
    productId: string | null;
    text: string;
    owner: string;
    deadline: Date | null;
    impact: string | null;
    resolvedAt: Date | null;
    stageNames: string[];
  }[];
  readonly stageStatuses: readonly {
    projectId: string;
    stageId: string;
    status: StageTrafficStatus;
  }[];
}

function selectSharedItems(
  items: ForeignContentSection["items"],
  sharedIds: ReadonlySet<string>,
): CrossAuthorSectionRow["items"] {
  return items
    .filter(
      (item): item is typeof item & { projectId: string } =>
        item.projectId !== null && sharedIds.has(item.projectId),
    )
    .map((item) => ({
      ...item,
      workflowStatus: itemWorkflowStatusSchema.parse(item.workflowStatus),
    }));
}

type CompleteForeignRisk = ForeignContentSection["risks"][number] & {
  readonly impact: string;
  readonly mitigation: string;
};

function selectSharedRisks(
  risks: readonly CompleteForeignRisk[],
  sharedIds: ReadonlySet<string>,
): CrossAuthorSectionRow["risks"] {
  return (
    risks
      .filter(
        (r): r is typeof r & { projectId: string } =>
          r.projectId != null && sharedIds.has(r.projectId),
      )
      // The DB column is a plain String (Risk_severity_check CHECK backs
      // the two-value vocabulary); narrow the Prisma-typed string here.
      .map((r) => ({
        ...r,
        severity: riskSeveritySchema.parse(r.severity),
      }))
  );
}

function selectSharedDecisions(
  decisions: ForeignContentSection["decisions"],
  sharedIds: ReadonlySet<string>,
): CrossAuthorSectionRow["decisions"] {
  return decisions
    .filter(isCompleteDecision)
    .filter(
      (d): d is typeof d & { productId: string } =>
        d.productId != null && sharedIds.has(d.productId),
    );
}

// Counted on the shared products only, like the content of the row: an
// unfinished record on the author's other products or on an Activity
// adds nothing here.
function countSharedOmissions(
  section: ForeignContentSection,
  sharedIds: ReadonlySet<string>,
): CrossAuthorSectionRow["recordOmissions"] {
  const onSharedProduct = (productId: string | null): boolean =>
    productId !== null && sharedIds.has(productId);
  return {
    risks: section.risks.filter((r) => !isCompleteRisk(r) && onSharedProduct(r.projectId)).length,
    decisions: section.decisions.filter(
      (d) => !isCompleteDecision(d) && onSharedProduct(d.productId),
    ).length,
    unknown: false,
  };
}

function deriveForeignStages(
  stageAssignments: readonly CrossAuthorStageAssignment[],
  stageStatuses: ForeignContentSection["stageStatuses"],
  risks: readonly CompleteForeignRisk[],
): CrossAuthorSectionRow["stages"] {
  // Foreign chips are risk-derived; persisted status is only the empty/non-empty base.
  const persistedStatus = indexNonNullStageStatuses(
    stageStatuses,
    (status) => `${status.projectId}::${status.stageId}`,
  );
  return stageAssignments.map((sa) => ({
    projectId: sa.projectId,
    stageName: sa.stageName,
    status: deriveStageStatus(
      persistedStatus.get(`${sa.projectId}::${sa.stageId}`),
      foreignCoveringRisks(sa.stageName, sa.projectId, risks),
    ),
  }));
}

function buildCrossAuthorContentRow(
  section: ForeignContentSection,
  authorEntry: CrossAuthorEntry,
): CrossAuthorSectionRow {
  const sharedIds = authorEntry.sharedProjectIds;
  // An incomplete risk or decision is its author's private draft: a co-owner
  // sees neither its text nor a stage status derived from it.
  const risks = section.risks.filter(isCompleteRisk);
  return {
    authorId: authorEntry.authorId,
    authorName: authorEntry.authorName,
    authorRole: authorEntry.authorRole,
    sharedProductIds: [...sharedIds],
    recordOmissions: countSharedOmissions(section, sharedIds),
    stages: deriveForeignStages(authorEntry.stageAssignments, section.stageStatuses, risks),
    // activity-first-class: the cross-lead grid is product-scoped — an
    // activity-parented row (null product FK) belongs to no shared product,
    // so the type-guard filter both narrows the type and excludes it.
    items: selectSharedItems(section.items, sharedIds),
    risks: selectSharedRisks(risks, sharedIds),
    decisions: selectSharedDecisions(section.decisions, sharedIds),
  };
}

export function buildCrossAuthorContentRows(
  sections: readonly ForeignContentSection[],
  authorEntries: ReadonlyMap<string, CrossAuthorEntry>,
): CrossAuthorSectionRow[] {
  return sections.flatMap((section) => {
    const authorEntry = authorEntries.get(section.authorId);
    return authorEntry ? [buildCrossAuthorContentRow(section, authorEntry)] : [];
  });
}

import type { Prisma } from "@prisma/client";
import type {
  CarryOverExecution,
  CarryOverRecord,
  ReportSectionReadModel,
} from "@weeklyreport/shared";

import { hasPreDedupeEligibleWork, type MatchedCarryOverSection } from "../carry-over-plan";

export interface PriorCarryOverExecution {
  readonly execution: CarryOverExecution;
  readonly records: readonly CarryOverRecord[] | null;
}

interface RowAuthorIndex {
  readonly sourceItemAuthors: ReadonlyMap<string, string>;
  readonly sourceDecisionAuthors: ReadonlyMap<string, string>;
  readonly targetItemAuthors: ReadonlyMap<string, string>;
  readonly targetDecisionAuthors: ReadonlyMap<string, string>;
}

function indexSectionRowAuthors(
  index: Map<string, string>,
  section: ReportSectionReadModel,
  selectRows: (section: ReportSectionReadModel) => readonly { readonly id?: string | undefined }[],
): void {
  for (const row of selectRows(section)) {
    if (row.id !== undefined) {
      index.set(row.id, section.authorId);
    }
  }
}

function indexRowAuthors(
  sections: readonly ReportSectionReadModel[],
  selectRows: (section: ReportSectionReadModel) => readonly { readonly id?: string | undefined }[],
): ReadonlyMap<string, string> {
  const index = new Map<string, string>();
  for (const section of sections) {
    indexSectionRowAuthors(index, section, selectRows);
  }
  return index;
}

function buildRowAuthorIndex(
  sourceSections: readonly ReportSectionReadModel[],
  targetSections: readonly ReportSectionReadModel[],
): RowAuthorIndex {
  return {
    sourceItemAuthors: indexRowAuthors(sourceSections, (section) => section.items),
    sourceDecisionAuthors: indexRowAuthors(sourceSections, (section) => section.decisions),
    targetItemAuthors: indexRowAuthors(targetSections, (section) => section.items),
    targetDecisionAuthors: indexRowAuthors(targetSections, (section) => section.decisions),
  };
}

function attributeRecordAuthors(record: CarryOverRecord, index: RowAuthorIndex): string[] {
  const candidates = [
    record.sourceItemId === null ? undefined : index.sourceItemAuthors.get(record.sourceItemId),
    record.targetItemId === null ? undefined : index.targetItemAuthors.get(record.targetItemId),
    record.sourceDecisionId === null
      ? undefined
      : index.sourceDecisionAuthors.get(record.sourceDecisionId),
    record.targetDecisionId === null
      ? undefined
      : index.targetDecisionAuthors.get(record.targetDecisionId),
  ];
  return candidates.filter((authorId): authorId is string => authorId !== undefined);
}

function attributePriorRecords(
  records: readonly CarryOverRecord[],
  sourceSections: readonly ReportSectionReadModel[],
  targetSections: readonly ReportSectionReadModel[],
): ReadonlySet<string> {
  const rowIndex = buildRowAuthorIndex(sourceSections, targetSections);
  const recordedAuthors = new Set<string>();
  const targets = new Set(targetSections.map((section) => section.authorId));
  for (const record of records) {
    const owners = attributeRecordAuthors(record, rowIndex);
    // Keep surviving targets even after their source section was removed.
    // A deleted source section may have no remaining match.
    if (owners.length === 0) return targets;
    for (const authorId of owners) recordedAuthors.add(authorId);
  }
  return new Set([...recordedAuthors].filter((authorId) => targets.has(authorId)));
}

function collectPriorRecordedAuthors(
  existing: PriorCarryOverExecution,
  sourceSections: readonly ReportSectionReadModel[],
  targetSections: readonly ReportSectionReadModel[],
): ReadonlySet<string> {
  const expectedRecordCount =
    existing.execution.carriedItemCount + existing.execution.carriedDecisionCount;
  if ((existing.records?.length ?? 0) < expectedRecordCount) {
    return new Set(targetSections.map((section) => section.authorId));
  }
  if (!existing.records?.length) return new Set();
  return attributePriorRecords(existing.records, sourceSections, targetSections);
}

// Pre-dedupe eligibility unioned with prior execution record owners (failing
// closed to all target authors whenever a prior record cannot be attributed).
export function selectParticipantAuthorIds(input: {
  readonly matchedPairs: readonly MatchedCarryOverSection[];
  readonly sourceSections: readonly ReportSectionReadModel[];
  readonly targetSections: readonly ReportSectionReadModel[];
  readonly existingExecution: PriorCarryOverExecution | null;
}): ReadonlySet<string> {
  const participants = new Set(
    input.matchedPairs
      .filter((pair) => hasPreDedupeEligibleWork(pair.sourceSection, pair.targetSection))
      .map((pair) => pair.authorId),
  );

  if (input.existingExecution !== null) {
    const recordedAuthors = collectPriorRecordedAuthors(
      input.existingExecution,
      input.sourceSections,
      input.targetSections,
    );
    for (const authorId of recordedAuthors) {
      participants.add(authorId);
    }
  }

  return participants;
}

type TargetReference = Pick<CarryOverRecord, "targetItemId" | "targetDecisionId">;

export interface RecordedTargetRows {
  filter: Prisma.ReportSectionWhereInput[];
  belongsTo: (section: ReportSectionReadModel) => boolean;
}

export function recordedTargetRows(records: readonly TargetReference[]): RecordedTargetRows {
  const items = new Set<string>();
  const decisions = new Set<string>();
  for (const record of records) {
    if (record.targetItemId !== null) items.add(record.targetItemId);
    if (record.targetDecisionId !== null) decisions.add(record.targetDecisionId);
  }
  return {
    filter: [
      { items: { some: { id: { in: [...items] } } } },
      { decisions: { some: { id: { in: [...decisions] } } } },
    ],
    belongsTo: (section: ReportSectionReadModel) =>
      section.items.some(({ id }) => id !== undefined && items.has(id)) ||
      section.decisions.some(({ id }) => id !== undefined && decisions.has(id)),
  };
}

export function areCarryOverRecordsCoveredBySections(
  records: readonly TargetReference[],
  sections: readonly ReportSectionReadModel[],
): boolean {
  if (records.length === 0) return true;
  const itemIds = new Set(
    sections.flatMap((section) =>
      section.items.flatMap((item) => (item.id === undefined ? [] : [item.id])),
    ),
  );
  const decisionIds = new Set(
    sections.flatMap((section) =>
      section.decisions.flatMap((decision) => (decision.id === undefined ? [] : [decision.id])),
    ),
  );
  return records.every((record) =>
    record.targetItemId !== null
      ? itemIds.has(record.targetItemId)
      : record.targetDecisionId !== null && decisionIds.has(record.targetDecisionId),
  );
}

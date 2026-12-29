import type { z } from "zod";

import type { AuthorReportSectionReadModel } from "../author-section.schema.js";
import type { IncompleteDraftSaveInput } from "../incomplete-record.schema.js";
import type { RecordOmission } from "./record-omission.schema.js";
import type { SubmitSectionInput } from "./section.schema.js";
import type { DraftSaveValidationError } from "./section-validation.types.js";

interface StageOwnershipRow {
  readonly stableId: string | undefined;
  readonly projectId: string | undefined;
  readonly stageNames: readonly string[];
}

interface StageOwnershipSource {
  readonly stableId?: string | undefined;
  readonly stageNames?: readonly string[] | undefined;
}

const toRow = (
  row: StageOwnershipSource,
  projectId: string | null | undefined,
): StageOwnershipRow => ({
  stableId: row.stableId,
  projectId: projectId ?? undefined,
  stageNames: row.stageNames ?? [],
});

// Assignment changes must not block edits to other fields. An empty list is
// historical only if it was already empty, never when clearing a stored stage.
const keepsStoredStages = (row: StageOwnershipRow, stored: readonly StageOwnershipRow[]): boolean =>
  row.stableId !== undefined &&
  stored.some(
    (candidate) =>
      candidate.stableId === row.stableId &&
      candidate.projectId === row.projectId &&
      (row.stageNames.length === 0
        ? candidate.stageNames.length === 0
        : row.stageNames.every((stage) => candidate.stageNames.includes(stage))),
  );

const authorOwnedStages = (
  section: AuthorReportSectionReadModel,
  projectId: string | undefined,
): readonly string[] =>
  (projectId === undefined
    ? section.projects
    : section.projects.filter((project) => project.projectId === projectId)
  ).flatMap((project) => project.ownedStages.map((stage) => stage.stageName));

const stageNotOwnedMessage = (
  stage: string,
  section: AuthorReportSectionReadModel,
  projectId: string | undefined,
): string => {
  const productName =
    section.projects.find((project) => project.projectId === projectId)?.projectName ??
    section.referencedProjects.find((project) => project.projectId === projectId)?.projectName;
  const productContext = productName ? ` on ${productName}` : "";
  return `Stage "${stage}" is not one you own${productContext}. Contact an admin to change your stage assignments.`;
};

function validateEmptyStages(
  projectId: string,
  unstaged: ReadonlySet<string>,
): readonly DraftSaveValidationError[] {
  if (unstaged.has(projectId)) return [];
  return [
    {
      code: "STAGE_NOT_OWNED",
      message: "Empty stages require an unstaged project in the section.",
    },
  ];
}

const validateStageRows = (
  payloadRows: readonly StageOwnershipRow[],
  storedRows: readonly StageOwnershipRow[],
  section: AuthorReportSectionReadModel,
): readonly DraftSaveValidationError[] => {
  const unstaged = unstagedProjects(section);
  return Object.freeze(
    payloadRows.flatMap((row) => {
      if (keepsStoredStages(row, storedRows)) return [];
      if (row.projectId !== undefined && row.stageNames.length === 0) {
        return validateEmptyStages(row.projectId, unstaged);
      }
      const owned = authorOwnedStages(section, row.projectId);
      const offending = row.stageNames.find((stage) => !owned.includes(stage));
      return offending === undefined
        ? []
        : [
            Object.freeze({
              code: "STAGE_NOT_OWNED" as const,
              message: stageNotOwnedMessage(offending, section, row.projectId),
            }),
          ];
    }),
  );
};

const recordRows = (records: Pick<IncompleteDraftSaveInput, "items" | "risks" | "decisions">) =>
  [
    records.items.map((row) => toRow(row, row.projectId)),
    records.risks.map((row) => toRow(row, row.projectId)),
    records.decisions.map((row) => toRow(row, row.productId)),
  ] as const;

/** Rejects new or changed payload record stages that the section author does not own. */
export function validateStageOwnership(
  section: AuthorReportSectionReadModel,
  input: IncompleteDraftSaveInput | SubmitSectionInput,
): readonly DraftSaveValidationError[] {
  const [items, risks, decisions] = recordRows(input);
  const [storedItems, storedRisks, storedDecisions] = recordRows(section);
  return Object.freeze([
    ...validateStageRows(items, storedItems, section),
    ...validateStageRows(risks, storedRisks, section),
    ...validateStageRows(decisions, storedDecisions, section),
  ]);
}

interface ProjectRecord {
  readonly stableId?: string | undefined;
  readonly projectId?: string | null | undefined;
  readonly productId?: string | null | undefined;
  readonly stageNames: readonly string[];
}

interface Section {
  readonly projects: readonly {
    readonly projectId: string;
    readonly stageSet: readonly unknown[];
    readonly ownedStages: readonly unknown[];
  }[];
  readonly referencedProjects: readonly { readonly projectId: string }[];
  readonly items: readonly ProjectRecord[];
  readonly risks: readonly ProjectRecord[];
  readonly decisions: readonly ProjectRecord[];
  readonly recordOmission?: RecordOmission | undefined;
}

/** Projects with neither assigned nor owned stages in any contribution. */
function unstagedProjects(section: Pick<Section, "projects">): Set<string> {
  const groups = Map.groupBy(section.projects, (project) => project.projectId);
  return new Set(
    [...groups]
      .filter(([, rows]) =>
        rows.every((row) => row.stageSet.length === 0 && row.ownedStages.length === 0),
      )
      .map(([id]) => id),
  );
}

/** Stored records can predate the first assignment, including one to another lead. */
export function addSectionStageIssues(section: Section, ctx: z.RefinementCtx): void {
  const unstaged = unstagedProjects(section);
  const parents = Map.groupBy(
    [...section.projects, ...section.referencedProjects],
    (project) => project.projectId,
  );
  const check = (
    parentId: string | null | undefined,
    row: ProjectRecord,
    path: (number | string)[],
  ) => {
    if (parentId == null || row.stageNames.length > 0 || unstaged.has(parentId)) return;
    if (row.stableId !== undefined && parents.get(parentId)?.length === 1) return;
    ctx.addIssue({
      code: "custom",
      path: [...path, "stageNames"],
      message: "Empty stages require an unstaged project or a stored record on a known project.",
    });
  };
  for (const key of ["items", "risks", "decisions"] as const) {
    section[key].forEach((row, i) => {
      check(row.projectId ?? row.productId, row, [key, i]);
    });
  }
  section.recordOmission?.buckets.forEach((bucket, i) => {
    if (bucket.parentKind === "product") {
      check(bucket.parentId, bucket, ["recordOmission", "buckets", i]);
    }
  });
}

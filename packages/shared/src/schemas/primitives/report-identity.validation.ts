import type { z } from "zod";

interface ReportIdentitySection {
  readonly reportSectionId: string;
  readonly authorId: string;
  readonly items: readonly { readonly id?: string | undefined }[];
  readonly risks: readonly { readonly id?: string | undefined }[];
  readonly decisions: readonly { readonly id?: string | undefined }[];
}

interface SectionPosition {
  readonly section: ReportIdentitySection;
  readonly sectionIndex: number;
}

function recordCollections(section: ReportIdentitySection) {
  return [
    ["item", section.items],
    ["risk", section.risks],
    ["decision", section.decisions],
  ] as const;
}

function indexFirstRecordLocations(sections: readonly ReportIdentitySection[]) {
  return new Map(
    sections
      .flatMap((section, sectionIndex) =>
        recordCollections(section).flatMap(([recordType, records]) =>
          records.flatMap((record, recordIndex) =>
            record.id === undefined
              ? []
              : [
                  [
                    `${recordType}:${record.id}`,
                    [sectionIndex, `${recordType}s`, recordIndex] as const,
                  ] as const,
                ],
          ),
        ),
      )
      .toReversed(),
  );
}

function sectionKeyChecks(sections: readonly ReportIdentitySection[]) {
  const firstIndexes = (field: "reportSectionId" | "authorId") =>
    new Map(sections.map((section, index) => [section[field], index] as const).toReversed());
  return [
    {
      field: "reportSectionId",
      subject: "Section",
      position: "index",
      first: firstIndexes("reportSectionId"),
    },
    {
      field: "authorId",
      subject: "Author",
      position: "section index",
      first: firstIndexes("authorId"),
    },
  ] as const;
}

function addDuplicateSectionKeyIssues(
  { section, sectionIndex }: SectionPosition,
  checks: ReturnType<typeof sectionKeyChecks>,
  context: z.RefinementCtx,
): void {
  checks.forEach(({ field, subject, position, first }) => {
    const previous = first.get(section[field]);
    if (previous === undefined || previous === sectionIndex) return;
    context.addIssue({
      code: "custom",
      path: ["sections", sectionIndex, field],
      message: `${subject} ${section[field]} is duplicated (also at ${position} ${previous}).`,
    });
  });
}

function addDuplicateRecordIssues(
  { section, sectionIndex }: SectionPosition,
  firstLocations: ReturnType<typeof indexFirstRecordLocations>,
  context: z.RefinementCtx,
): void {
  recordCollections(section).forEach(([recordType, records]) => {
    records.forEach((record, recordIndex) => {
      if (record.id === undefined) return;
      const identity = `${recordType}:${record.id}` as const;
      const previous = firstLocations.get(identity);
      if (previous === undefined) return;
      if (previous[0] === sectionIndex && previous[2] === recordIndex) return;
      context.addIssue({
        code: "custom",
        path: ["sections", sectionIndex, `${recordType}s`, recordIndex, "id"],
        message: `Record identity ${identity} is duplicated (also at section index ${previous[0]}, ${previous[1]} index ${previous[2]}).`,
      });
    });
  });
}

/**
 * Keeps every report snapshot collection addressable without ambiguity.
 * Record ids are namespaced by their frozen collection type: an item and a
 * risk may legitimately share a database id, while two items may not.
 */
export function addReportIdentityIssues(
  report: { readonly sections: readonly ReportIdentitySection[] },
  context: z.RefinementCtx,
): void {
  const keyChecks = sectionKeyChecks(report.sections);
  const firstRecordLocations = indexFirstRecordLocations(report.sections);

  report.sections.forEach((section, sectionIndex) => {
    addDuplicateSectionKeyIssues({ section, sectionIndex }, keyChecks, context);
    addDuplicateRecordIssues({ section, sectionIndex }, firstRecordLocations, context);
  });
}

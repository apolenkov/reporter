import type { SourceCitation } from "@weeklyreport/shared";

import type { GroundedAnswer } from "../application/report-assistant/report-assistant.ports.js";
import type { GroundingBundle } from "./context-builder.js";
import { uniqueStrings } from "./decision-classification/entity-resolver.catalog.js";

export type CitationValidationResult =
  | Readonly<{ kind: "valid"; citations: readonly SourceCitation[] }>
  | Readonly<{ kind: "invalid"; unknownSourceIds: readonly string[] }>;

export type GroundedAnswerCitationValidationResult =
  | Readonly<{ kind: "valid"; citations: readonly SourceCitation[] }>
  | Readonly<{ kind: "invalid"; issues: readonly string[] }>;

export function validateCitationIds(
  sourceIds: readonly string[],
  bundle: GroundingBundle,
): CitationValidationResult {
  const sources = new Map(
    bundle.evidence.map((evidence) => [evidence.source.sourceId, evidence.source]),
  );
  const unknownSourceIds = uniqueStrings(sourceIds.filter((sourceId) => !sources.has(sourceId)));
  return unknownSourceIds.length > 0
    ? { kind: "invalid", unknownSourceIds }
    : {
        kind: "valid",
        citations: uniqueStrings(sourceIds).flatMap((sourceId) => {
          const citation = sources.get(sourceId);
          return citation ? [citation] : [];
        }),
      };
}

const inlineSourceIds = (answerMarkdown: string): readonly string[] =>
  [...answerMarkdown.matchAll(/\[(S\d+)\]/gu)].map((match) => match[1] ?? "");

const sameSequence = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index]);

const lacksRequiredCitation = (
  { insufficientEvidence, sourceIds }: GroundedAnswer,
  inline: readonly string[],
): boolean => !insufficientEvidence && (sourceIds.length === 0 || inline.length === 0);

const breaksCitationOrder = (declared: readonly string[], inline: readonly string[]): boolean => {
  const declaredUnique = uniqueStrings(declared);
  return declared.length !== declaredUnique.length || !sameSequence(declaredUnique, inline);
};

export function validateGroundedAnswerCitations(
  answer: GroundedAnswer,
  bundle: GroundingBundle,
): GroundedAnswerCitationValidationResult {
  const declared = [...answer.sourceIds];
  const inline = uniqueStrings(inlineSourceIds(answer.answerMarkdown));
  const idValidation = validateCitationIds(declared, bundle);
  const inlineValidation = validateCitationIds(inline, bundle);
  const checks: readonly (readonly [issue: string, failed: boolean])[] = [
    ["missing_citation", lacksRequiredCitation(answer, inline)],
    ["unknown_source", idValidation.kind === "invalid"],
    ["unknown_source", inlineValidation.kind === "invalid"],
    ["citation_order_invalid", breaksCitationOrder(declared, inline)],
  ];
  const issues = checks.filter(([, failed]) => failed).map(([issue]) => issue);
  if (issues.length > 0) return { kind: "invalid", issues: uniqueStrings(issues) };
  return {
    kind: "valid",
    citations: idValidation.kind === "valid" ? idValidation.citations : [],
  };
}

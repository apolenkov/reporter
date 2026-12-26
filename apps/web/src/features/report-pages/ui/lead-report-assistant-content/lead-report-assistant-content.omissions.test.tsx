// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { RecordOmissionSummary } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { LeadReportAssistantContent } from "./lead-report-assistant-content";

const noop = () => undefined;

type Outcome = NonNullable<Parameters<typeof LeadReportAssistantContent>[0]["outcome"]>;

const answer = (coverage: RecordOmissionSummary): Extract<Outcome, { kind: "ok" }> => ({
  kind: "ok",
  answerMarkdown: "The release is on track.",
  citations: [],
  coverage,
  metadata: { truncated: false, insufficientEvidence: false },
});

function renderOutcome(outcome: Outcome) {
  render(
    <LeadReportAssistantContent
      outcome={outcome}
      onClarification={noop}
      onEditQuestion={noop}
      onRetry={noop}
    />,
  );
  return screen.queryByRole("note", {
    name: "Records the assistant leaves out",
  });
}

const RESULT_ALERTS: readonly (readonly [string, Outcome])[] = [
  ["provider_unavailable", { kind: "provider_unavailable" }],
  [
    "provider_unavailable rate limit",
    { kind: "provider_unavailable", rateLimit: { retryAfterSeconds: 30 } },
  ],
  ["ai_not_configured", { kind: "ai_not_configured" }],
  ["provider_response_incomplete", { kind: "provider_response_incomplete" }],
  ["resource_limited", { kind: "resource_limited", retryAfterSeconds: 30 }],
  ["invalid_plan", { kind: "invalid_plan" }],
];

const RESULT_STATUSES: readonly (readonly [string, Outcome])[] = [
  ["no_results", { kind: "no_results", coverage: { risks: 0, decisions: 0, unknown: false } }],
  ["result_set_too_large", { kind: "result_set_too_large" }],
  ["semantic_index_pending", { kind: "semantic_index_pending" }],
];

describe("LeadReportAssistantContent left-out records", () => {
  it("says beside an answer what the assistant does not read", () => {
    expect(renderOutcome(answer({ risks: 2, decisions: 1, unknown: false }))).toHaveTextContent(
      "The assistant does not read 2 unfinished risks and 1 unfinished decision, still being written.",
    );
  });

  it("says it with an empty answer, so nothing found is not read as nothing exists", () => {
    expect(
      renderOutcome({
        kind: "no_results",
        coverage: { risks: 1, decisions: 0, unknown: false },
      }),
    ).toHaveTextContent("The assistant does not read 1 unfinished risk, still being written.");
  });

  it("stays silent about reports published before counting", () => {
    expect(renderOutcome(answer({ risks: 0, decisions: 0, unknown: true }))).toBeNull();
  });

  it("stays silent when nothing is left out", () => {
    expect(renderOutcome(answer({ risks: 0, decisions: 0, unknown: false }))).toBeNull();
  });

  it("announces an outcome explanation as a calm status", () => {
    renderOutcome({
      kind: "no_results",
      coverage: { risks: 0, decisions: 0, unknown: false },
    });

    expect(screen.getByRole("status")).toHaveTextContent("No matching report records");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("announces a bounded answer notice as a calm status", () => {
    renderOutcome({
      ...answer({ risks: 0, decisions: 0, unknown: false }),
      metadata: { truncated: true, insufficientEvidence: false },
    });

    expect(screen.getByRole("status")).toHaveTextContent("Showing a bounded result");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // Table-driven case: the callback arguments follow the case-tuple positions.
  it.each(RESULT_ALERTS)("announces the %s refusal as an alert", (_name, outcome) => {
    renderOutcome(outcome);

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });

  // Table-driven case: the callback arguments follow the case-tuple positions.
  it.each(RESULT_STATUSES)("announces %s calmly as a status", (_name, outcome) => {
    renderOutcome(outcome);

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders a plain answer and a clarification without an alert or status", () => {
    renderOutcome(answer({ risks: 0, decisions: 0, unknown: false }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();

    renderOutcome({
      kind: "clarification_required",
      options: [{ label: "CRM Portal", token: "token-crm" }],
      total: 1,
      truncated: false,
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

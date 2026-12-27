import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { ItemOutcomeEvent } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import type { WeeklyReportItem, WeeklyReportRisk } from "../../../report-sections";
import { Gutter, RankMark } from "./accordion-row-primitives";
import { EscalationRow, ItemRow, RiskRow } from "./accordion-rows";

const risk: WeeklyReportRisk = {
  id: "risk-1",
  badge: "blocked",
  stage: "Development",
  owner: "Lead One",
  severity: "blocked",
  text: "Auth is flaky — Impact: Users cannot log in — Mitigation: Fixing timeout",
  problem: "Auth is flaky",
  impact: "Users cannot log in",
  mitigation: "Fixing timeout",
};

describe("RankMark", () => {
  it("keeps the priority number readable on the gold marker", () => {
    render(<RankMark rank={1} />);

    const marker = screen.getByText("Priority 1");
    expect(marker).toHaveTextContent("1");
    expect(marker).toHaveClass("bg-[var(--color-brand-gold)]", "text-[var(--color-foreground)]");
  });
});

describe("RiskRow", () => {
  it("renders the problem inside a block container, not a span", () => {
    const { container } = render(<RiskRow risk={risk} />);

    // The problem text must not live inside a <span> that wraps block
    // children — block-in-span is invalid HTML the parser would break.
    const problem = screen.getByText("Auth is flaky");
    expect(problem.closest("[data-accordion-row]")).toHaveAttribute("id", "report-risk-risk-1");
    const problemParent = problem.parentElement;
    expect(problemParent).not.toBeNull();
    if (problemParent) {
      expect(problemParent.tagName).toBe("DIV");
    }
    expect(container.querySelector("span > div")).toBeNull();
  });

  it("renders impact and mitigation when present", () => {
    render(<RiskRow risk={risk} />);
    expect(screen.getByText("Impact")).toBeInTheDocument();
    expect(screen.getByText("Users cannot log in")).toBeInTheDocument();
    expect(screen.getByText("Mitigation")).toBeInTheDocument();
    expect(screen.getByText("Fixing timeout")).toBeInTheDocument();
  });
});

describe("ItemRow", () => {
  it("keeps the Won't do actor and time when the outcome history omits the resolution event", () => {
    const item: WeeklyReportItem = {
      id: "item-1",
      stageLead: "Lead One",
      stage: "Development",
      owner: "Lead One",
      text: "Retire the legacy export",
      status: "in-progress",
      resolution: {
        kind: "wont_do",
        eventId: "00000000-0000-4000-8000-000000000002",
        reason: "Replaced by the new export",
        actorId: "00000000-0000-4000-8000-000000000003",
        actorName: "Lead Two",
        occurredAt: "2026-10-20T10:15:00Z",
        previousState: {
          type: "current",
          workflowStatus: "in_progress",
          pausedReason: null,
          nextStepText: null,
          text: "Retire the legacy export",
        },
      },
      outcomeHistory: [
        {
          id: "00000000-0000-4000-8000-000000000004",
          stableId: "00000000-0000-4000-8000-000000000005",
          outcome: "plan_next",
          reason: null,
          actorId: "00000000-0000-4000-8000-000000000006",
          actorName: "Lead One",
          occurredAt: "2026-10-19T09:00:00Z",
        } as ItemOutcomeEvent,
      ],
    };

    render(<ItemRow item={item} />);

    expect(screen.getByText(/Planned next step by Lead One/)).toBeInTheDocument();
    expect(
      screen.getByText(/Marked Won't do by Lead Two · 2026-10-20 10:15 UTC/),
    ).toBeInTheDocument();
  });

  it("centers sequential row numbers against the first line of item text", () => {
    const item: WeeklyReportItem = {
      id: "item-2",
      stageLead: "Lead One",
      stage: "Development",
      owner: "Lead One",
      text: "Align row numbers with item text",
      status: "in-progress",
    };

    render(<ItemRow item={item} index={0} />);

    const marker = screen.getByText("1.");
    expect(marker).toHaveClass("leading-none");
    expect(marker.parentElement).toHaveClass("flex", "min-h-5.5", "items-center");
  });
});

describe("Gutter stage list", () => {
  it("glues the dot inside each non-last stage and splits words wider than the column", () => {
    render(<Gutter stage={"Analysis \u00B7 Development"} owner="AL" />);

    const analysis = screen.getByText("Analysis");
    const development = screen.getByText("Development");
    // A stage wraps at its own spaces; `overflow-wrap: anywhere` shrinks the
    // box min-content too, so a word wider than the column breaks inside the
    // box instead of inflating the wrapper over the neighbour.
    for (const stage of [analysis, development]) {
      expect(stage).not.toHaveClass("whitespace-nowrap");
      expect(stage).toHaveClass("inline-block", "max-w-full", "[overflow-wrap:anywhere]");
    }
    // The wrapper caps the width the stage boxes are measured against.
    expect(development.parentElement).toHaveClass("min-w-0", "max-w-full");
    expect(development.parentElement).not.toHaveClass("hyphens-auto", "[overflow-wrap:anywhere]");
    // The visible middot travels inside the non-last stage box, glued to the
    // stage end by a non-breaking space, so a wrapped stage cannot strand it
    // past the column edge; the last stage carries no dot.
    const dot = analysis.querySelector("[aria-hidden='true']");
    expect(dot).not.toBeNull();
    expect(dot?.textContent).toBe("\u00A0\u00B7");
    expect(development.querySelector("[aria-hidden='true']")).toBeNull();
    // The visible dot is aria-hidden: an sr-only comma keeps the stages apart.
    const comma = dot?.previousElementSibling;
    expect(comma).not.toBeNull();
    expect(comma).toHaveClass("sr-only");
    expect(comma?.textContent).toBe(",");
    // Only a plain space sits between the boxes: the line breaks there.
    expect(analysis.nextSibling?.nodeType).toBe(3); // text node
    expect(analysis.nextSibling?.textContent).toBe(" ");
  });

  it("keeps a single stage as plain text with the owner beside it", () => {
    render(<Gutter stage="Development" owner="AL" />);

    expect(screen.getByText("Development")).toHaveClass(
      "inline-block",
      "max-w-full",
      "[overflow-wrap:anywhere]",
    );
    expect(screen.getByText("AL")).toBeInTheDocument();
  });
});

it("gives status words their own line on phones and enough space in wide rows", () => {
  render(
    <ItemRow
      item={{
        id: "item-blocked",
        stageLead: "Lead One",
        stage: "Development",
        owner: "Lead One",
        text: "Waiting for access",
        status: "blocked",
      }}
    />,
  );
  const badge = screen.getByText("Blocked");
  expect(badge).toHaveClass("[overflow-wrap:normal]", "whitespace-normal");
  expect(badge).toHaveClass("max-sm:shrink-0");
  expect(badge.parentElement).toHaveClass("max-sm:before:w-[2.4375rem]", "max-sm:mb-2");
  const row = badge.closest("[data-accordion-row]");
  expect(row?.className).toContain("minmax(6.5rem,max-content)");
  expect(row).toHaveClass("max-sm:[&>:nth-child(5)]:col-span-full");
});

it("aligns escalation labels with the description on phones", () => {
  render(<EscalationRow description="Access denied" severity="blocked" />);
  const badge = screen.getByText("Blocked");
  expect(badge.parentElement).toHaveClass("max-sm:before:w-[2.4375rem]", "max-sm:mb-2");
  expect(badge).toHaveClass("max-sm:shrink-0");
});

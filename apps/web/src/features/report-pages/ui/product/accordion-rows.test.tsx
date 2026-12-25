import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { ItemOutcomeEvent } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import type { WeeklyReportItem, WeeklyReportRisk } from "../../../report-sections";
import { Gutter, RankMark } from "./accordion-row-primitives";
import { ItemRow, RiskRow } from "./accordion-rows";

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
  it("breaks only after the separator and keeps the stages apart for screen readers", () => {
    render(<Gutter stage={"Analysis \u00B7 Development"} owner="AL" />);

    const analysis = screen.getByText("Analysis");
    const development = screen.getByText("Development");
    // A stage wraps at its own spaces and only a too-wide word breaks inside,
    // so the text stays in the column instead of spilling over the neighbour.
    for (const stage of [analysis, development]) {
      expect(stage).not.toHaveClass("whitespace-nowrap");
      expect(stage).toHaveClass("inline-block", "max-w-full", "[overflow-wrap:break-word]");
    }
    // The line may wrap only after the separator, never before the middot.
    const separator = development.previousElementSibling;
    expect(separator).not.toBeNull();
    expect(separator?.textContent).toBe("\u00A0\u00B7 ");
    expect(separator).toHaveAttribute("aria-hidden", "true");
    // The visible middot is hidden from readers: a screen-reader comma keeps
    // the stages from being read as one glued word.
    const comma = separator?.previousElementSibling;
    expect(comma).not.toBeNull();
    expect(comma).toHaveClass("sr-only");
    expect(comma?.textContent).toBe(", ");
    // The wrapper must not hyphenate or split words anywhere.
    expect(analysis.parentElement).not.toHaveClass("hyphens-auto", "[overflow-wrap:anywhere]");
  });

  it("keeps a single stage as plain text with the owner beside it", () => {
    render(<Gutter stage="Development" owner="AL" />);

    expect(screen.getByText("Development")).toHaveClass(
      "inline-block",
      "max-w-full",
      "[overflow-wrap:break-word]",
    );
    expect(screen.getByText("AL")).toBeInTheDocument();
  });
});

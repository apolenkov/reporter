// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createDemoSection } from "../../../../test-utils/fixtures";
import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import type { HeadActivityRecords } from "../../../report-sections";
import { DirectionsCard } from "./directions-card";
import { directionGist, groupDirections } from "./directions-model";

function card(overrides: Partial<HeadActivityRecords>): HeadActivityRecords {
  return {
    key: "k",
    reportSectionId: "s",
    authorId: "a",
    authorName: "Ada Lovelace",
    canReview: false,
    activityName: "Support",
    tone: "on-track",
    note: null,
    linkedProducts: [],
    currentItems: [],
    nextItems: [],
    risks: [],
    decisions: [],
    ...overrides,
  };
}

describe("groupDirections", () => {
  it("separates events, marks without a reason and quiet directions", () => {
    const event = card({ note: "Held three releases" });
    const unexplained = card({ tone: "at-risk" });
    const quiet = card({ note: " " });

    expect(groupDirections([event, unexplained, quiet])).toEqual({
      events: [event],
      noReason: [unexplained],
      quiet: [quiet],
    });
  });

  it("takes the note as the line of a direction", () => {
    expect(directionGist(card({ note: "Held three releases" }))).toBe("Held three releases");
    expect(directionGist(card({}))).toBeUndefined();
  });
});

const ACTIVITY_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function sectionWith(overrides: ReportSectionFixture) {
  return makeReportSectionFixture({ ...createDemoSection(), ...overrides });
}

function directions(status: "green" | "red", lead?: string) {
  const section = sectionWith({
    activities: [
      { activityId: ACTIVITY_ID, activityName: "Incident duty", status, derivedStatus: status },
    ],
    items: [],
    risks: [],
    decisions: [],
  });
  return <DirectionsCard sections={[section]} review={undefined} lead={lead} />;
}

describe("DirectionsCard", () => {
  it("opens a direction's records by the arrow and says the counts to a screen reader", () => {
    const section = sectionWith({
      activities: [{ activityId: ACTIVITY_ID, activityName: "Incident duty", status: "green" }],
      items: [
        {
          id: "11111111-1111-4111-8111-111111111123",
          activityId: ACTIVITY_ID,
          type: "current",
          text: "Handled the night pages",
          tag: "delivery",
          workflowStatus: "in_progress",
          carriedOver: false,
        },
      ],
      risks: [],
      decisions: [],
    });
    render(<DirectionsCard sections={[section]} review={undefined} />);

    const arrow = screen.getByRole("button", { name: /Current 1.*Incident duty/ });
    expect(arrow).toHaveTextContent("");
    expect(arrow).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(arrow);
    expect(arrow).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByText("Handled the night pages").length).toBeGreaterThan(0);
  });

  it("never hyphenates the author name on a narrow row", () => {
    const section = sectionWith({
      authorName: "Платёжникова",
      activities: [{ activityId: ACTIVITY_ID, activityName: "Incident duty", status: "green" }],
      items: [
        {
          id: "33333333-3333-4333-8333-333333333333",
          activityId: ACTIVITY_ID,
          type: "current",
          text: "Closed the incident",
          tag: "delivery",
          workflowStatus: "in_progress",
          carriedOver: false,
        },
      ],
      risks: [],
      decisions: [],
    });
    render(<DirectionsCard sections={[section]} review={undefined} />);

    const name = screen.getByText("Платёжникова");
    expect(name).toHaveClass("[overflow-wrap:anywhere]");
    expect(name.closest(".hyphens-auto, .whole-word")).toBeNull();
    expect(name).not.toHaveClass("truncate");
  });

  it("draws no arrow for a direction without records", () => {
    render(directions("red"));
    fireEvent.click(screen.getByRole("button", { name: /reason not stated.*Incident duty/ }));

    expect(screen.getByRole("heading", { name: "Incident duty" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /details for/ })).not.toBeInTheDocument();
  });

  it("names the list after its lead, so two leads give two different landmarks", () => {
    render(
      <>
        {directions("red", "Ada L.")}
        {directions("red", "Grace H.")}
      </>,
    );

    expect(screen.getByRole("region", { name: "Directions: Ada L." })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Directions: Grace H." })).toBeInTheDocument();
  });

  it("marks a list without any event as empty on paper only", () => {
    const { rerender } = render(directions("green"));
    expect(screen.getByTestId("activity-status-strip")).toHaveAttribute("data-print-empty", "true");

    rerender(directions("red"));
    expect(screen.getByTestId("activity-status-strip")).not.toHaveAttribute("data-print-empty");
  });

  it("draws nothing when no section carries a direction", () => {
    const { container } = render(
      <DirectionsCard sections={[createDemoSection()]} review={undefined} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps the records of unavailable directions apart for each author", () => {
    const detached = (authorId: string, authorName: string, text: string) =>
      sectionWith({
        reportSectionId: authorId,
        authorId,
        authorName,
        activities: [],
        items: [
          {
            id: authorId,
            activityId: ACTIVITY_ID,
            type: "current",
            text,
            tag: "delivery",
            workflowStatus: "planned",
            carriedOver: false,
          },
        ],
        risks: [],
        decisions: [],
      });
    render(
      <DirectionsCard
        sections={[
          detached("88888888-8888-4888-8888-888888888881", "Ada Lovelace", "First record"),
          detached("88888888-8888-4888-8888-888888888882", "Grace Hopper", "Second record"),
        ]}
        review={undefined}
      />,
    );

    const rows = screen.getAllByRole("listitem").filter((row) => row.querySelector("h3"));
    expect(rows).toHaveLength(2);
    for (const arrow of screen.getAllByRole("button", { name: /details for/ })) {
      fireEvent.click(arrow);
    }
    expect(rows[0]).toHaveTextContent("First record");
    expect(rows[0]).not.toHaveTextContent("Second record");
    expect(rows[1]).toHaveTextContent("Second record");
  });
});

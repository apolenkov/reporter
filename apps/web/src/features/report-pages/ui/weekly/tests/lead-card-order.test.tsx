// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createDemoSection } from "../../../../../test-utils/fixtures";
import { makeReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import { makeReport } from "../../product/product-accordion.fixtures";
import { orderLeadCards } from "../weekly-report-content/lead-card-order";
import { ReportLeadBody } from "../weekly-report-content/weekly-report-page-content";
import type { LeadGroup } from "../weekly-report-content/weekly-report-page-helpers";

type Status = "on-track" | "at-risk" | "blocked";

function group(id: string, name: string, ...statuses: Status[]): LeadGroup {
  const products = statuses.map((status, index) =>
    makeReport({
      id: `${id}-${index}`,
      name: `Product ${id} ${index}`,
      leads: name,
      status,
      decisions: [{ id: `d-${id}-${index}`, badge: "", owner: "", text: "Agreed", comments: [] }],
    }),
  );
  return { id, name, products };
}

function direction(authorId: string, authorName: string) {
  return makeReportSectionFixture({
    ...createDemoSection(),
    reportSectionId: authorId,
    authorId,
    authorName,
    activities: [
      { activityId: "a1", activityName: "Incident duty", status: "red", derivedStatus: "red" },
    ],
    items: [],
    risks: [],
    decisions: [],
  });
}

const GROUPS = [
  group("calm", "Calm C.", "on-track"),
  group("risk", "Risk R.", "at-risk", "at-risk"),
  group("first", "First F.", "blocked", "at-risk"),
  group("duty", "Duty D.", "on-track"),
];
const SECTIONS = [direction("duty", "Duty D.")];

describe("orderLeadCards", () => {
  it("puts blocked leads first, counting directions, and keeps the order inside a rank", () => {
    const cards = orderLeadCards(GROUPS, SECTIONS, "en");

    expect(cards.map((card) => card.group.id)).toEqual(["first", "duty", "risk", "calm"]);
    expect(cards.map((card) => card.worst)).toEqual(["blocked", "blocked", "at-risk", "on-track"]);
    expect(cards.map((card) => card.trouble)).toEqual([
      ["blocked", "at-risk"],
      ["blocked"],
      ["at-risk", "at-risk"],
      [],
    ]);
  });
});

describe("lead cards", () => {
  it("counts the trouble by the heading and does not repeat the lead in the rows", () => {
    render(
      <ReportLeadBody
        leadGroups={GROUPS}
        activitySections={SECTIONS}
        focusedProductId={undefined}
        scrollTargetProductId={undefined}
        focusedLeadId={undefined}
        overviewNavigationEpochs={new Map()}
        review={undefined}
      />,
    );

    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "First F.",
      "Duty D.",
      "Risk R.",
      "Calm C.",
    ]);
    expect(headings[0]?.parentElement).toHaveTextContent("1 blocked, 1 at risk");
    expect(headings[2]?.parentElement).toHaveTextContent("2 at risk");
    expect(headings[2]?.parentElement).not.toHaveTextContent("blocked");
    expect(headings[3]?.parentElement).toHaveTextContent(/^Calm C\.$/);
    for (const name of ["First F.", "Duty D.", "Risk R.", "Calm C."]) {
      const card = screen.getByRole("region", { name });
      // Shown once: a row keeps the name only for a screen reader, in its button.
      const shown = within(card).getAllByText(name, { ignore: "script, style, .sr-only" });
      expect(shown).toHaveLength(1);
    }
  });
});

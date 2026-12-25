// @vitest-environment jsdom
// A portfolio at its stated ceiling: fifty lead cards, product names and
// decision texts at the 500-character limit the schemas allow. The page must
// render every card, keep the trouble order and show the long texts whole.
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { makeDecision, makeReport } from "../../product/product-accordion.fixtures";
import { orderLeadCards } from "../weekly-report-content/lead-card-order";
import { ReportLeadBody } from "../weekly-report-content/weekly-report-page-content";
import type { LeadGroup } from "../weekly-report-content/weekly-report-page-helpers";

type Status = "on-track" | "at-risk" | "blocked";

const LONG_TEXT = "A".repeat(SAFE_TEXT_MAX_LENGTH);
const GROUP_COUNT = 50;

function productName(index: number): string {
  return `Product ${String(index).padStart(2, "0")} `.padEnd(SAFE_TEXT_MAX_LENGTH, "x");
}

function leadName(index: number): string {
  return `Lead${String(index).padStart(2, "0")} Q.`;
}

function leadStatus(index: number): Status {
  if (index === 0) return "blocked";
  return index <= 4 ? "at-risk" : "on-track";
}

function leadGroups(): LeadGroup[] {
  return Array.from({ length: GROUP_COUNT }, (_, index) => ({
    id: `lead-${index}`,
    name: leadName(index),
    products: [
      makeReport({
        id: `product-${index}`,
        name: productName(index),
        leads: leadName(index),
        status: leadStatus(index),
        decisions: [makeDecision({ id: `decision-${index}`, text: LONG_TEXT })],
      }),
    ],
  }));
}

function leadSections(): HTMLElement[] {
  return screen.getAllByRole("region").filter((element) => element.tagName === "SECTION");
}

describe("lead cards with a full portfolio of longest allowed texts", () => {
  const groups = leadGroups();

  it("keeps the blocked lead first, then the at-risk leads, the rest in their order", () => {
    const cards = orderLeadCards(groups, [], "en");

    expect(cards).toHaveLength(GROUP_COUNT);
    expect(cards.map((card) => card.group.id).slice(0, 5)).toEqual([
      "lead-0",
      "lead-1",
      "lead-2",
      "lead-3",
      "lead-4",
    ]);
    expect(cards.map((card) => card.group.id).slice(5)).toEqual(
      Array.from({ length: GROUP_COUNT - 5 }, (_, index) => `lead-${String(index + 5)}`),
    );
  });

  it("renders all fifty cards and keeps the longest texts whole", () => {
    render(
      <ReportLeadBody
        leadGroups={groups}
        activitySections={[]}
        focusedProductId={undefined}
        scrollTargetProductId={undefined}
        focusedLeadId={undefined}
        overviewNavigationEpochs={new Map()}
        review={undefined}
        defaultOpenContentSections
      />,
    );

    expect(leadSections()).toHaveLength(GROUP_COUNT);

    const first = screen.getByRole("region", { name: leadName(0) });
    expect(within(first).getByText(productName(0))).toBeInTheDocument();
    expect(within(first).getAllByText(LONG_TEXT)).toHaveLength(1);
    const firstHeading = screen.getByRole("heading", { level: 2, name: leadName(0) });
    expect(firstHeading.parentElement).toHaveTextContent("1 blocked");

    const calm = screen.getByRole("region", { name: leadName(GROUP_COUNT - 1) });
    expect(within(calm).getByText(productName(GROUP_COUNT - 1))).toBeInTheDocument();
    expect(within(calm).getAllByText(LONG_TEXT)).toHaveLength(1);
    const calmHeading = screen.getByRole("heading", { level: 2, name: leadName(GROUP_COUNT - 1) });
    const lastName = leadName(GROUP_COUNT - 1).replace(".", String.raw`\.`);
    expect(calmHeading.parentElement).toHaveTextContent(new RegExp(`^${lastName}$`));
  });
});

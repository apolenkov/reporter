// @vitest-environment jsdom
//
// a11y regression coverage for apps/web/src/features/dashboard/ui/dashboard-source-slot/kpi-cards.tsx.
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { KpiData } from "../../model/dashboard";
import { KpiCards } from "./kpi-cards";

const baseData: KpiData = {
  submitted: 5,
  total: 8,
  pendingCount: 3,
  deadlineLabel: "Thu",
  deadlineTime: "5:00 PM",
  blockedCount: 2,
  atRiskCount: 1,
  issueProductCount: 2,
  markedProductCount: 0,
  includesDrafts: true,
  decisionCount: 4,
};

describe("KpiCards — a11y regression", () => {
  it("exposes exactly three landmark regions with distinct names and section roots", () => {
    render(<KpiCards data={baseData} />);

    const regions = screen.getAllByRole("region");
    expect(regions).toHaveLength(3);
    regions.forEach((region) => expect(region.tagName.toLowerCase()).toBe("section"));
    const names = regions.map((r) => r.getAttribute("aria-label"));
    expect(names).toEqual([
      "Lead reports: 5 of 8, 3 pending",
      "Deadline: Thu, 5:00 PM",
      "Risks: 2 blocked, 1 at risk, 4 decisions. 3 issues in 2 products, drafts included",
    ]);
  });

  it("uses singular noun forms when a count is 1", () => {
    render(
      <KpiCards
        data={{
          ...baseData,
          blockedCount: 1,
          atRiskCount: 0,
          issueProductCount: 1,
          includesDrafts: false,
          decisionCount: 1,
        }}
      />,
    );

    const risksRegion = screen.getByRole("region", {
      name: "Risks: 1 blocked, 0 at risk, 1 decision. 1 issue in 1 product",
    });
    expect(within(risksRegion).getByText("1 issue in 1 product")).toBeVisible();
    expect(within(risksRegion).getByText("decision")).toBeVisible();
    expect(within(risksRegion).queryByText("decisions")).toBeNull();
  });

  it.each([
    [{ blockedCount: 8, atRiskCount: 3, issueProductCount: 7 }, "11 проблем в 7 продуктах"],
    [{ blockedCount: 1, atRiskCount: 0, issueProductCount: 1 }, "1 проблема в 1 продукте"],
    [{ blockedCount: 0, atRiskCount: 0, issueProductCount: 0 }, "Проблем нет"],
  ])("names the unit and the draft selection in Russian for %o", (counts, scope) => {
    const card = (includesDrafts: boolean) => (
      <I18nProvider initialLocale="ru">
        <KpiCards data={{ ...baseData, ...counts, includesDrafts }} />
      </I18nProvider>
    );
    const { rerender } = render(card(false));
    expect(screen.getByText(scope)).toBeVisible();

    rerender(card(true));
    expect(screen.getByText(`${scope}, с учётом черновиков`)).toBeVisible();
  });

  it("reflects updated counts when data changes", () => {
    render(<KpiCards data={{ ...baseData, submitted: 8, total: 8, pendingCount: 0 }} />);
    expect(
      screen.getByRole("region", {
        name: "Lead reports: 8 of 8, 0 pending",
      }),
    ).toBeInTheDocument();
  });

  it("renders no last-week comparison, since the read model carries no prior-period data", () => {
    render(<KpiCards data={baseData} />);

    const section = screen.getByRole("region", {
      name: /^Lead reports: 5 of 8, 3 pending$/,
    });
    expect(section.textContent).not.toMatch(/last week/i);
    expect(section).toHaveTextContent("3 pending");
  });

  it("exposes the Submissions region and conic ring without NaN when totals are zero", () => {
    const zeroData: KpiData = {
      ...baseData,
      submitted: 0,
      total: 0,
      pendingCount: 0,
    };
    const { container } = render(<KpiCards data={zeroData} />);

    const section = screen.getByRole("region", {
      name: /^Lead reports: 0 of 0, 0 pending$/,
    });
    expect(section.getAttribute("aria-label")).not.toContain("NaN");

    const ring = container.querySelector<HTMLElement>("[title]");
    expect(ring).not.toBeNull();
    if (ring === null) throw new Error("conic ring not found");
    expect(ring.getAttribute("title")).toBe("0 of 0 reporters submitted this week (0%)");
    expect(ring.style.background).toContain("0% 0%");
    expect(ring.style.background).not.toContain("NaN");
    expect(container.textContent).not.toContain("NaN");
  });

  it("states marks without a risk as their own number, also to a screen reader", () => {
    render(<KpiCards data={{ ...baseData, markedProductCount: 2 }} />);

    expect(screen.getByText("Products marked without a risk: 2")).toBeVisible();
    expect(
      screen.getByRole("region", { name: /Products marked without a risk: 2$/ }),
    ).toBeVisible();
  });
});

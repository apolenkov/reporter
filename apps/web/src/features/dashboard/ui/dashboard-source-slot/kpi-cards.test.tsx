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
  total: 10,
  pendingCount: 5,
  groupSubmitted: 5,
  groupTotal: 8,
  groupPendingCount: 3,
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
      "Reporter submissions: my group 5 of 8, whole organization 5 of 10, 3 awaiting in my group",
      "Deadline: Thu, 5:00 PM",
      "Risks: 2 blocked, 1 at risk, 4 decisions. 3 issues in 2 products, drafts included",
    ]);
  });

  it("labels my group and the whole organization directly without a title explanation", () => {
    render(<KpiCards data={baseData} />);

    const submissions = screen.getByRole("region", { name: /^Reporter submissions:/ });
    expect(submissions).toHaveTextContent("My group 5 of 8 · whole organization 5 of 10");
    expect(submissions).toHaveTextContent("3 awaiting in my group");
    expect(submissions.querySelectorAll("[title]")).toHaveLength(0);
  });

  it("renders the submissions and risks cards as links with the URL states", () => {
    render(
      <KpiCards
        data={baseData}
        queueHref="/head/dashboard?queue=pending"
        risksHref="/head/dashboard?risks=1"
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/head/dashboard?queue=pending");
    expect(links[0]).toHaveTextContent("My group 5 of 8");
    expect(links[1]).toHaveAttribute("href", "/head/dashboard?risks=1");
    expect(links[1]).toHaveTextContent("Risks & Blockers");
    for (const link of links) {
      expect(link).toHaveClass(
        "h-full",
        "w-full",
        "items-center",
        "justify-start",
        "p-3",
        "focus-visible:ring-2",
      );
      expect(link.parentElement).toHaveClass("flex", "items-center");
    }
    for (const region of screen.getAllByRole("region")) {
      expect(region).toHaveClass("items-center");
    }
  });

  it("shows only the whole-organization count when group scope is hidden", () => {
    render(<KpiCards data={{ ...baseData, groupScopeVisible: false }} />);

    const submissions = screen.getByRole("region", {
      name: "Reporter submissions: whole organization 5 of 10",
    });
    expect(submissions).toHaveTextContent("whole organization 5 of 10");
    expect(submissions).not.toHaveTextContent("My group");
    expect(submissions).not.toHaveTextContent("awaiting");
    expect(within(submissions).getByTestId("submission-ring")).toHaveTextContent("5/10");
    expect(within(submissions).getByTestId("submission-ring").style.background).toContain("50%");
  });

  it("wraps phrases between the count caption pair at narrow widths", () => {
    render(<KpiCards data={baseData} />);

    const submissions = screen.getByRole("region", { name: /^Reporter submissions:/ });
    const nowrap = Array.from(submissions.querySelectorAll(".whitespace-nowrap")).map(
      (element) => element.textContent,
    );
    expect(nowrap).toEqual(["5 of 8", "5 of 10", "3 awaiting"]);
    const pendingBadge = screen.getByText("3 awaiting").parentElement;
    expect(pendingBadge).not.toHaveClass("whitespace-nowrap");
    expect(pendingBadge).toHaveClass("inline-block");
  });

  it("renders the risks card as static content without links at zero issues", () => {
    render(
      <KpiCards
        data={{
          ...baseData,
          blockedCount: 0,
          atRiskCount: 0,
          issueProductCount: 0,
          decisionCount: 0,
        }}
      />,
    );

    const risks = screen.getByRole("region", { name: /^Risks: 0 blocked, 0 at risk/ });
    expect(within(risks).queryByRole("link")).toBeNull();
    expect(risks.querySelector("[aria-expanded]")).toBeNull();
    expect(within(risks).getByText("Risks & Blockers")).toBeVisible();
  });

  it("marks active filter and expansion states on the card links", () => {
    render(
      <KpiCards
        data={baseData}
        queueHref="/head/dashboard"
        risksHref="/head/dashboard"
        queueFiltered
        risksExpanded
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAttribute("aria-current", "true");
    expect(links[1]).toHaveAttribute("aria-expanded", "true");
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
      name: "Risks: 1 blocked, 0 at risk, 1 decision. 1 issue in 1 product, submitted only",
    });
    expect(within(risksRegion).getByText("1 issue in 1 product, submitted only")).toBeVisible();
    expect(within(risksRegion).getByText("decision")).toBeVisible();
    expect(within(risksRegion).queryByText("decisions")).toBeNull();
  });

  it.each([
    {
      locale: "ru" as const,
      counts: { blockedCount: 8, atRiskCount: 3, issueProductCount: 7 },
      submitted: "11 проблем в 7 продуктах, только отправленное",
      drafts: "11 проблем в 7 продуктах, с учётом черновиков",
    },
    {
      locale: "ru" as const,
      counts: { blockedCount: 1, atRiskCount: 0, issueProductCount: 1 },
      submitted: "1 проблема в 1 продукте, только отправленное",
      drafts: "1 проблема в 1 продукте, с учётом черновиков",
    },
    {
      locale: "ru" as const,
      counts: { blockedCount: 0, atRiskCount: 0, issueProductCount: 0 },
      submitted: "В отправленных разделах проблем нет",
      drafts: "Проблем нет, с учётом черновиков",
    },
    {
      locale: "en" as const,
      counts: { blockedCount: 0, atRiskCount: 0, issueProductCount: 0 },
      submitted: "No issues in submitted sections",
      drafts: "No issues, drafts included",
    },
  ])("names the unit and the draft selection: $submitted", (scenario) => {
    const { locale, counts, submitted, drafts } = scenario;
    const card = (includesDrafts: boolean) => (
      <I18nProvider initialLocale={locale}>
        <KpiCards data={{ ...baseData, ...counts, includesDrafts }} />
      </I18nProvider>
    );
    const { rerender } = render(card(false));
    expect(screen.getByText(submitted)).toBeVisible();
    expect(screen.getByRole("region", { name: (name) => name.endsWith(submitted) })).toBeVisible();

    rerender(card(true));
    expect(screen.getByText(drafts)).toBeVisible();
    expect(screen.getByRole("region", { name: (name) => name.endsWith(drafts) })).toBeVisible();
  });

  it("reflects updated counts when data changes", () => {
    render(
      <KpiCards
        data={{
          ...baseData,
          submitted: 8,
          total: 8,
          pendingCount: 0,
          groupSubmitted: 8,
          groupTotal: 8,
          groupPendingCount: 0,
        }}
      />,
    );
    expect(
      screen.getByRole("region", {
        name: "Reporter submissions: my group 8 of 8, whole organization 8 of 8, 0 awaiting in my group",
      }),
    ).toBeInTheDocument();
  });

  it("renders no last-week comparison, since the read model carries no prior-period data", () => {
    render(<KpiCards data={baseData} />);

    const section = screen.getByRole("region", {
      name: /^Reporter submissions: my group 5 of 8, whole organization 5 of 10, 3 awaiting in my group$/,
    });
    expect(section.textContent).not.toMatch(/last week/i);
    expect(section).toHaveTextContent("3 awaiting in my group");
  });

  it("exposes the Submissions region and conic ring without NaN when totals are zero", () => {
    const zeroData: KpiData = {
      ...baseData,
      submitted: 0,
      total: 0,
      pendingCount: 0,
      groupSubmitted: 0,
      groupTotal: 0,
      groupPendingCount: 0,
    };
    const { container } = render(<KpiCards data={zeroData} />);

    const section = screen.getByRole("region", {
      name: /^Reporter submissions: my group 0 of 0, whole organization 0 of 0, 0 awaiting in my group$/,
    });
    expect(section.getAttribute("aria-label")).not.toContain("NaN");

    const ring = screen.getByTestId("submission-ring");
    expect(ring.style.background).toContain("0% 0%");
    expect(ring.style.background).not.toContain("NaN");
    expect(container.textContent).not.toContain("NaN");
  });

  it("states marks without a risk as their own number, also to a screen reader", () => {
    render(<KpiCards data={{ ...baseData, markedProductCount: 2 }} />);

    expect(screen.getByText("Products with a status without a risk: 2")).toBeVisible();
    expect(
      screen.getByRole("region", { name: /Products with a status without a risk: 2$/ }),
    ).toBeVisible();
  });
});

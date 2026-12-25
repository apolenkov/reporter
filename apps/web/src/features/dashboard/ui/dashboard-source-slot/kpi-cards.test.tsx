// @vitest-environment jsdom
//
// a11y regression coverage for apps/web/src/features/dashboard/ui/dashboard-source-slot/kpi-cards.tsx.
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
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

const submissionsLink = () => screen.getByRole("link", { name: /sent/ });

describe("KpiCards — figures", () => {
  it("names the submissions region with both scopes and shows the group count", () => {
    render(<KpiCards data={baseData} />);

    const region = screen.getByRole("region", {
      name: "Reporter submissions: my group 5\u00A0of\u00A08, whole organization 5\u00A0of\u00A010, 3 awaiting in my group",
    });
    expect(region).toHaveTextContent("5 of 8");
    expect(region).toHaveTextContent("sent in my group; whole organization 5 of 10");
    expect(region.querySelectorAll("[title]")).toHaveLength(0);
  });

  it("leads each figure to its own list", () => {
    render(
      <KpiCards
        data={baseData}
        queueHref="/head/dashboard?queue=pending"
        risksHref="/head/dashboard?risks=1"
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/head/dashboard?queue=pending",
      "/head/dashboard?risks=1",
      "/head/dashboard?risks=1",
    ]);
    expect(links[1]).toHaveTextContent("2 blockers");
    expect(links[2]).toHaveTextContent("1 risk");
    for (const link of links) expect(link).toHaveClass("h-full", "focus-visible:ring-2");
    for (const icon of document.querySelectorAll("svg")) {
      expect(icon).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("counts the blocker's products, each once however often it repeats", () => {
    const item = (productId: string, description: string) => ({
      productId,
      authorId: "author",
      severity: "blocked" as const,
      includesDrafts: true,
      product: productId,
      stage: "Testing",
      assignee: "Anna",
      description,
    });
    const items = [item("alpha", "first"), item("alpha", "second"), item("beta", "third")];
    render(<KpiCards data={{ ...baseData, blockedCount: 3, atRiskCount: 0 }} items={items} />);

    expect(screen.getByRole("link", { name: /blockers/ })).toHaveTextContent("3 blockers");
    expect(screen.getByRole("link", { name: /blockers/ })).toHaveTextContent(
      "in 2 products, drafts included",
    );
  });

  it("shows only the whole-organization count when group scope is hidden", () => {
    render(<KpiCards data={{ ...baseData, groupScopeVisible: false }} />);

    const region = screen.getByRole("region", {
      name: "Reporter submissions: whole organization 5\u00A0of\u00A010",
    });
    expect(region).toHaveTextContent("5 of 10");
    expect(region).toHaveTextContent("sent across the organization");
    expect(region).not.toHaveTextContent("my group");
  });

  it("keeps zero blockers and risks calm, without a link", () => {
    render(<KpiCards data={{ ...baseData, blockedCount: 0, atRiskCount: 0 }} />);

    expect(screen.getAllByRole("link")).toEqual([submissionsLink()]);
    expect(screen.getAllByText("none, drafts included")).toHaveLength(2);
  });

  it("marks active filter and expansion states on the figure links", () => {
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

  it.each([
    {
      locale: "ru" as const,
      blockedCount: 1,
      word: "блокер",
      note: "в одном продукте, только отправленное",
      zero: "нет в отправленных",
    },
    {
      locale: "ru" as const,
      blockedCount: 8,
      word: "блокеров",
      note: "в одном продукте, только отправленное",
      zero: "нет в отправленных",
    },
    {
      locale: "en" as const,
      blockedCount: 1,
      word: "blocker",
      note: "in one product, submitted only",
      zero: "none in submitted sections",
    },
  ])("words $blockedCount of $word and the draft selection", (scenario) => {
    const { locale, blockedCount, word, note, zero } = scenario;
    render(
      <I18nProvider initialLocale={locale}>
        <KpiCards
          data={{
            ...baseData,
            blockedCount,
            atRiskCount: 0,
            issueProductCount: 1,
            includesDrafts: false,
          }}
        />
      </I18nProvider>,
    );

    expect(screen.getByText(word)).toBeVisible();
    expect(screen.getByText(note)).toBeVisible();
    expect(screen.getByText(zero)).toBeVisible();
  });

  it("renders no NaN and no last-week comparison when totals are zero", () => {
    const zeroes = { submitted: 0, total: 0, groupSubmitted: 0, groupTotal: 0 };
    const { container } = render(
      <KpiCards data={{ ...baseData, ...zeroes, pendingCount: 0, groupPendingCount: 0 }} />,
    );

    expect(screen.getByRole("region").getAttribute("aria-label")).not.toContain("NaN");
    expect(container.textContent).not.toContain("NaN");
    expect(container.textContent).not.toMatch(/last week/i);
  });
});

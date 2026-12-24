import { beforeEach, describe, expect, it, vi } from "vitest";

import { toastError, toastSuccess } from "./weekly-report-page.section-filter.test-support";
vi.mock("../../../../../shared/lib/query/cache-keys", () => ({
  invalidateDashboard: vi.fn(),
  invalidateLeadForm: vi.fn(),
  invalidateLeadHistory: vi.fn(),
  invalidatePeriodLifecycle: vi.fn(),
  invalidateReview: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]): void => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]): void => {
      toastError(...args);
    },
    info: vi.fn(),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));
// @vitest-environment jsdom
// @vitest-environment jsdom
import { screen, waitFor, waitForElementToBeRemoved } from "@testing-library/react";
import { buildEscalationsFromReadSections } from "@weeklyreport/shared";

import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import type { ReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import {
  AUTHOR_ID_A,
  makeWeeklyReportData,
  PRODUCT_ID_A,
  PRODUCT_ID_B,
} from "../tests/weekly-report-page-harness";
import {
  renderWeeklyReportPage,
  showAllSections,
} from "../weekly-report-content/weekly-report-page-test-harness";
import {
  AUTHOR_ID_B,
  draftSection,
  submittedSection,
  TWO_PRODUCT_OVERVIEW,
} from "./weekly-report-page.section-filter.test-support";
function riskRows(text: string): readonly Element[] {
  return [...document.querySelectorAll('[data-accordion-row="risk"]')].filter((row) =>
    row.textContent.includes(text),
  );
}

describe("WeeklyReportPage — Submitted/All filter + anti-empty-state (§7) — 1", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
  });
  function accordionCard(productId: string): HTMLElement | null {
    return document.getElementById(`report-product-${productId}`);
  }
  async function waitForReadyPage(): Promise<void> {
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
  }
  it("defaults to submitted-only: a draft-only product is hidden until Show all reveals it", async () => {
    renderWeeklyReportPage(
      makeWeeklyReportData("open", {
        portfolioOverview: TWO_PRODUCT_OVERVIEW,
        leadSections: [submittedSection(), draftSection()],
      }),
    );

    await waitForReadyPage();

    // The draft-only product has its row, but no submitted section to open.
    expect(accordionCard(PRODUCT_ID_A)).not.toBeNull();
    expect(screen.getByRole("button", { name: /Product Beta/ })).toBeInTheDocument();
    expect(document.getElementById(`report-product-${PRODUCT_ID_B}-panel`)).toBeNull();

    // TRUTH invariant: the filter narrows what opens, not the header count.
    expect(screen.getByTestId("report-page-status")).toHaveTextContent(
      "Submitted 4 of 6 reporters",
    );
    expect(screen.getByText(/^statuses with drafts:/)).toBeInTheDocument();

    await showAllSections();
    await waitFor(() => {
      expect(document.getElementById(`report-product-${PRODUCT_ID_B}-panel`)).not.toBeNull();
    });
    expect(screen.getByText(/^statuses with drafts:/)).toBeInTheDocument();
  });
});
describe("WeeklyReportPage — Submitted/All filter + anti-empty-state (§7) — 2", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
  });
  async function waitForReadyPage(): Promise<void> {
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
  }
  it("uses short lead labels in lead scope while keeping the raw identity in the anchor", async () => {
    const rawName = "Иванова Алиса Петровна";
    renderWeeklyReportPage(
      makeWeeklyReportData("open", {
        portfolioOverview: [
          {
            ...expectDefined(TWO_PRODUCT_OVERVIEW[0]),
            leadNames: [rawName],
          },
        ],
        leadSections: [{ ...submittedSection(), authorName: rawName }],
      }),
      { scope: "lead" },
    );

    await waitForReadyPage();

    expect(screen.getByRole("region", { name: "Иванова А.П." })).toHaveTextContent("Иванова А.П.");
    expect(screen.queryByText(rawName)).toBeNull();
    expect(document.getElementById(`report-lead-${AUTHOR_ID_A}`)).not.toBeNull();
  });
});
describe("WeeklyReportPage — Submitted/All filter + anti-empty-state (§7) — 3", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
  });
  async function waitForReadyPage(): Promise<void> {
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
  }
  it.each(["product", "lead"] as const)(
    "scopes derived signals to submitted sections in %s scope while keeping the full portfolio",
    async (scope) => {
      const submitted = {
        ...submittedSection(),
        projects: [
          {
            projectId: PRODUCT_ID_A,
            projectName: "Product Alpha",
            trafficLight: "green" as const,
            ownedStages: [
              {
                stageId: "33333333-3333-4333-8333-aaaaaaaaaa10",
                stageName: "Development",
                sortOrder: 0,
                status: "green" as const,
              },
            ],
          },
        ],
        items: [],
        risks: [
          {
            id: "33333333-3333-4333-8333-aaaaaaaaaa11",
            projectId: PRODUCT_ID_A,
            risk: "Submitted release blocker",
            impact: "Release stops",
            mitigation: "Escalate",
            severity: "blocked" as const,
            stageNames: ["Development"],
          },
          {
            id: "33333333-3333-4333-8333-aaaaaaaaaa12",
            projectId: PRODUCT_ID_A,
            risk: "Submitted capacity risk",
            impact: "Latency rises",
            mitigation: "Scale out",
            severity: "at-risk" as const,
            stageNames: ["Testing"],
          },
        ],
      } satisfies ReportSectionFixture;
      const draft = {
        ...draftSection(),
        projects: [
          {
            projectId: PRODUCT_ID_A,
            projectName: "Product Alpha",
            trafficLight: "green" as const,
          },
        ],
        items: [],
        risks: [
          {
            id: "55555555-5555-4555-8555-bbbbbbbbbbb2",
            projectId: PRODUCT_ID_A,
            risk: "Draft vendor outage",
            impact: "Requests fail",
            mitigation: "Use fallback",
            severity: "blocked" as const,
            stageNames: ["Development"],
          },
        ],
      } satisfies ReportSectionFixture;

      const fullReport = makeWeeklyReportData("open", {
        portfolioOverview: [
          {
            productId: PRODUCT_ID_A,
            productName: "Product Alpha",
            worstStatus: "red",
            stageCount: 2,
            leadNames: ["Alice", "Bob"],
            leadIds: [AUTHOR_ID_A, AUTHOR_ID_B],
          },
        ],
        leadSections: [submitted, draft],
        escalations: [],
      });
      const escalations = buildEscalationsFromReadSections(fullReport.leadSections);
      expect(escalations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "blocked",
            description: "Submitted release blocker",
          }),
          expect.objectContaining({
            type: "unresolved_risk",
            description: "Submitted capacity risk",
          }),
        ]),
      );
      renderWeeklyReportPage({ ...fullReport, escalations }, { scope });

      await waitForReadyPage();

      const overview =
        scope === "product"
          ? document.getElementById(`report-product-${PRODUCT_ID_A}-toggle`)
          : null;
      if (overview) expect(overview).toHaveTextContent("Blocked");
      expect(screen.queryByText("Draft vendor outage")).not.toBeInTheDocument();
      expect(riskRows("Submitted release blocker")).toHaveLength(1);
      expect(riskRows("Submitted capacity risk")).toHaveLength(1);

      await showAllSections();

      expect(riskRows("Draft vendor outage")).toHaveLength(1);
      if (overview) expect(overview).toHaveTextContent("Blocked");
    },
  );
});

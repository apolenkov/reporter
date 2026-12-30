import { beforeEach, describe, expect, it, vi } from "vitest";

import { toastError, toastSuccess } from "./weekly-report-page.section-filter.fixtures";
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
import { screen, waitFor, waitForElementToBeRemoved, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  buildEscalationsFromReadSections,
  buildPortfolioProductsFromSnapshotSections,
} from "@weeklyreport/shared";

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
} from "./weekly-report-page.section-filter.fixtures";
const markedSections = () => screen.getAllByText("Unknown: no risk recorded");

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
  it("keeps the drafted status on the row and the submitted records in its section", async () => {
    const draft = {
      ...draftSection(),
      projects: [
        {
          projectId: PRODUCT_ID_A,
          projectName: "Product Alpha",
          trafficLight: "red" as const,
        },
      ],
      risks: [
        {
          id: "33333333-3333-4333-8333-bbbbbbbbbb11",
          projectId: PRODUCT_ID_A,
          risk: "Draft release blocker",
          impact: "Release stops",
          mitigation: "Use fallback",
          severity: "blocked" as const,
        },
      ],
      items: (draftSection().items ?? []).map((item) => ({
        ...item,
        projectId: PRODUCT_ID_A,
      })),
    } satisfies ReportSectionFixture;
    const submitted = submittedSection();
    const fixtureReport = makeWeeklyReportData("open", {
      portfolioOverview: [],
      leadSections: [draft, submitted],
    });
    const fullReport = {
      ...fixtureReport,
      portfolioOverview: buildPortfolioProductsFromSnapshotSections(fixtureReport.leadSections),
      escalations: buildEscalationsFromReadSections(fixtureReport.leadSections),
    };

    renderWeeklyReportPage(fullReport, { scope: "product" });
    await waitForReadyPage();

    const product = expectDefined(accordionCard(PRODUCT_ID_A));
    const header = within(product).getByRole("button", { name: /Product Alpha/ });
    // The closed row says the drafted status and what submitted sections alone give.
    expect(header).toHaveTextContent("Blocked");
    expect(header).toHaveTextContent("from a draft; submitted only: on track");
    // The opened section stays with the submitted author.
    const panel = expectDefined(document.getElementById(`report-product-${PRODUCT_ID_A}-panel`));
    for (const item of draft.items) expect(panel).not.toHaveTextContent(item.text);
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
  it.each(["product", "lead"] as const)(
    "re-derives a co-owned mark signal from the submitted section in %s scope",
    async (scope) => {
      const draft = {
        ...draftSection(),
        projects: [
          {
            projectId: PRODUCT_ID_A,
            projectName: "Product Alpha",
            trafficLight: "green" as const,
            ownedStages: [
              {
                stageId: "77777777-7777-4777-8777-777777777771",
                stageName: "Development",
                sortOrder: 1,
                status: "red" as const,
              },
            ],
          },
        ],
        items: [
          {
            id: "55555555-5555-4555-8555-bbbbbbbbbbb3",
            projectId: PRODUCT_ID_A,
            type: "current" as const,
            text: "Draft co-owner work",
            tag: "Dev",
            workflowStatus: "in_progress" as const,
            stageNames: ["Development"],
            carriedOver: false,
          },
        ],
      } satisfies ReportSectionFixture;
      const submitted = {
        ...submittedSection(),
        projects: [
          {
            projectId: PRODUCT_ID_A,
            projectName: "Product Alpha",
            trafficLight: "green" as const,
            ownedStages: [
              {
                stageId: "77777777-7777-4777-8777-777777777771",
                stageName: "Development",
                sortOrder: 1,
                status: "red" as const,
              },
            ],
          },
        ],
      } satisfies ReportSectionFixture;
      const fullReport = makeWeeklyReportData("open", {
        portfolioOverview: [
          {
            productId: PRODUCT_ID_A,
            productName: "Product Alpha",
            worstStatus: "green",
            stageCount: 1,
            leadNames: ["Bob", "Alice"],
            leadIds: [AUTHOR_ID_B, AUTHOR_ID_A],
          },
        ],
        leadSections: [draft, submitted],
        escalations: [],
      });
      const escalations = buildEscalationsFromReadSections(fullReport.leadSections);
      expect(escalations.filter(({ type }) => type === "unbacked_mark")).toEqual([
        expect.objectContaining({ leadName: "Bob" }),
      ]);

      renderWeeklyReportPage({ ...fullReport, escalations }, { scope });

      await waitForReadyPage();

      expect(screen.queryByText("Draft co-owner work")).not.toBeInTheDocument();
      expect(markedSections()).toHaveLength(1);

      await showAllSections();

      expect(screen.getAllByText("Draft co-owner work").length).toBeGreaterThan(0);
      // By lead, each co-owner's own section carries its own mark.
      expect(markedSections()).toHaveLength(scope === "lead" ? 2 : 1);
    },
  );
});
describe("WeeklyReportPage — Submitted/All filter + anti-empty-state (§7) — 3", () => {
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
  it("a draft row reveals and opens a product hidden by submitted-only", async () => {
    renderWeeklyReportPage(
      makeWeeklyReportData("open", {
        portfolioOverview: TWO_PRODUCT_OVERVIEW,
        leadSections: [submittedSection(), draftSection()],
      }),
    );

    await waitForReadyPage();
    const draftCard = screen.getByRole("button", { name: /Product Beta/ });
    expect(draftCard).not.toHaveAttribute("aria-controls");
    await userEvent.click(draftCard);

    await waitFor(() => {
      const product = expectDefined(accordionCard(PRODUCT_ID_B));
      expect(product).not.toBeNull();
      expect(
        within(product).getByRole("button", {
          name: /Product Beta/,
        }),
      ).toHaveAttribute("aria-expanded", "true");
    });
    expect(screen.getByRole("button", { name: "All sections" })).toBeInTheDocument();
  });
});

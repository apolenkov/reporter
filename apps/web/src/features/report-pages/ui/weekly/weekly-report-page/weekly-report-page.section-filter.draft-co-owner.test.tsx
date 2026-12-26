import { vi } from "vitest";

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
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  buildEscalationsFromReadSections,
  buildPortfolioProductsFromSnapshotSections,
  weeklyReportReadModelSchema,
} from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  AUTHOR_ID_A,
  makeWeeklyReportData,
  PRODUCT_ID_A,
} from "../tests/weekly-report-page-harness";
import {
  renderWeeklyReportPage,
  showAllSections,
} from "../weekly-report-content/weekly-report-page-test-harness";
import {
  AUTHOR_ID_B,
  draftSection,
  submittedSection,
} from "./weekly-report-page.section-filter.fixtures";
describe("WeeklyReportPage — mark-only draft co-owner delivery — 1", () => {
  it.each(["submitted-first", "draft-first"] as const)(
    "reveals each author's own marked panel, %s",
    async (order) => {
      const submitted = {
        ...submittedSection(),
        projects: [
          {
            projectId: PRODUCT_ID_A,
            projectName: "Shared red product",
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
      };
      const draft = {
        ...draftSection(),
        items: [],
        projects: [
          {
            projectId: PRODUCT_ID_A,
            projectName: "Shared red product",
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
      };
      const data = makeWeeklyReportData("open", {
        leadSections: order === "submitted-first" ? [submitted, draft] : [draft, submitted],
        portfolioOverview: [],
      });
      const escalations = buildEscalationsFromReadSections(data.leadSections);
      expect(escalations.filter((row) => row.type === "unbacked_mark")).toHaveLength(1);
      renderWeeklyReportPage(
        weeklyReportReadModelSchema.parse({
          ...data,
          escalations,
          portfolioOverview: buildPortfolioProductsFromSnapshotSections(data.leadSections),
        }),
        { scope: "lead" },
      );
      await waitFor(() => {
        expect(screen.queryByTestId("weekly-report-skeleton")).not.toBeInTheDocument();
      });
      expect(screen.getByRole("button", { name: "Only submitted sections" })).toBeInTheDocument();
      await showAllSections();
      // A product with a mark and no record waits among the quiet ones.
      for (const group of screen.getAllByRole("button", { name: /^No records:/ })) {
        await userEvent.setup().click(group);
      }
      const bob = document.getElementById(`report-lead-${AUTHOR_ID_B}-product-${PRODUCT_ID_A}`);
      expect(bob).not.toBeNull();
      const alice = document.getElementById(`report-lead-${AUTHOR_ID_A}-product-${PRODUCT_ID_A}`);
      expect(alice).not.toBeNull();
      if (!bob || !alice) throw new Error("Expected both own product panels");
      expect(within(bob).getByRole("button", { name: /shared red product/i })).toBeEnabled();
      await userEvent
        .setup()
        .click(within(bob).getByRole("button", { name: /shared red product/i }));
      await userEvent
        .setup()
        .click(within(alice).getByRole("button", { name: /shared red product/i }));
      // Each author's own mark is noted once in that author's own panel.
      for (const panel of [alice, bob]) {
        expect(within(panel).getAllByText("Blocked status without a blocker")).toHaveLength(1);
      }
      expect(within(bob).getByText("No updates")).toBeInTheDocument();
    },
  );
});

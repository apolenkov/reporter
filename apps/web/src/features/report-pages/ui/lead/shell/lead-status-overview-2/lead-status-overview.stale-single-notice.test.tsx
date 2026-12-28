// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { LeadOpenWorkHistoryOccurrence } from "@weeklyreport/shared";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { pollUntil, PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// One earlier commitment keeps the register section on screen while its refresh fails.
const carriedWork: LeadOpenWorkHistoryOccurrence = {
  source: "published",
  reportId: "b0000000-0000-4000-8000-000000000010",
  reportSectionId: "b0000000-0000-4000-8000-000000000011",
  periodStart: new Date("2026-07-06T00:00:00.000Z"),
  periodEnd: new Date("2026-07-12T00:00:00.000Z"),
  parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
  item: {
    id: "b0000000-0000-4000-8000-000000000012",
    stableId: "b0000000-0000-4000-8000-000000000013",
    projectId: PROJECT_ID,
    activityId: null,
    type: "next",
    text: "Deferred provider rollout",
    tag: "delivery",
    workflowStatus: "postponed",
    carriedOver: false,
    pausedReason: null,
    stageNames: ["Development"],
  },
};

function settledClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

async function openSettledOverview(wrapperProps: Omit<ComponentProps<typeof Wrapper>, "children">) {
  const queryClient = settledClient();
  render(
    <Wrapper client={queryClient} openWork={[carriedWork]} {...wrapperProps}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByTestId("lead-status-overview-page");
  await pollUntil(() => {
    expect(queryClient.isFetching()).toBe(0);
  });
  fireEvent.click(screen.getByRole("button", { name: /^Last week/ }));
  return queryClient;
}

describe("one page message over the open work register", () => {
  it("keeps one message when the overview and the register refresh both fail, and its retry repeats both reads", async () => {
    let failing = false;
    let overviewReads = 0;
    let registerReads = 0;
    const queryClient = await openSettledOverview({
      failOverview: () => {
        overviewReads += 1;
        return failing;
      },
      failOpenWork: () => {
        registerReads += 1;
        return failing;
      },
    });

    failing = true;
    await act(async () => {
      await Promise.all([
        queryClient.refetchQueries({ queryKey: [["leadForm", "statusOverview"]] }),
        queryClient.refetchQueries({ queryKey: [["leadForm", "openWork"]] }),
      ]);
    });

    await screen.findByText("Overview could not refresh. Showing the last loaded overview.");
    // The register line stays quiet under the page message: one message for the screen.
    expect(screen.queryByTestId("stale-data-notice")).toBeNull();
    expect(screen.queryByTestId("stale-data-line")).toBeNull();

    const before = { overview: overviewReads, register: registerReads };
    fireEvent.click(screen.getByRole("button", { name: "Retry overview" }));
    // The warning speaks for the register too, so its retry repeats the register read.
    await pollUntil(() => {
      expect(overviewReads).toBeGreaterThan(before.overview);
      expect(registerReads).toBeGreaterThan(before.register);
    });
  });

  it("repeats the register read from the stale notice retry when only a form refresh failed", async () => {
    let failing = false;
    let registerReads = 0;
    const queryClient = await openSettledOverview({
      failForm: () => failing,
      failOpenWork: () => {
        registerReads += 1;
        return false;
      },
    });

    failing = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: [["leadForm", "byPeriod"]] });
    });

    const notice = await screen.findByTestId("stale-data-notice");
    const before = registerReads;
    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    // The notice silences the register line, so its retry must repeat that read as well.
    await pollUntil(() => {
      expect(registerReads).toBeGreaterThan(before);
    });
  });

  it("leaves no empty register section under the page message", async () => {
    let failing = false;
    const queryClient = await openSettledOverview({
      openWork: [],
      failOverview: () => failing,
      failOpenWork: () => failing,
    });

    failing = true;
    await act(async () => {
      await Promise.all([
        queryClient.refetchQueries({ queryKey: [["leadForm", "statusOverview"]] }),
        queryClient.refetchQueries({ queryKey: [["leadForm", "openWork"]] }),
      ]);
    });

    await screen.findByText("Overview could not refresh. Showing the last loaded overview.");
    expect(screen.queryByRole("region", { name: "Open work from earlier periods" })).toBeNull();
  });

  it("keeps a never-loaded register out of a second alert under the page message", async () => {
    let formFailing = false;
    const queryClient = await openSettledOverview({
      failForm: () => formFailing,
      failOpenWork: () => true,
    });

    // While no page message exists the register speaks for itself, alert and Retry included.
    const region = await screen.findByRole("region", { name: "Open work from earlier periods" });
    expect(within(region).getByRole("alert")).toHaveTextContent(/could not be loaded/u);

    formFailing = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: [["leadForm", "byPeriod"]] });
    });

    await screen.findByTestId("stale-data-notice");
    // The page notice repeats the register read too, so its Retry covers this
    // failure: the register keeps its reason on screen but drops the second alert.
    expect(within(region).queryByRole("alert")).toBeNull();
    expect(within(region).getByText(/could not be loaded/u)).toBeInTheDocument();
  });

  it("reports a failed refresh of the loaded empty register and repeats the read from its line", async () => {
    let failing = false;
    let registerReads = 0;
    const queryClient = await openSettledOverview({
      openWork: [],
      failOpenWork: () => {
        registerReads += 1;
        return failing;
      },
    });
    // An empty register with a working refresh has nothing to show.
    expect(screen.queryByTestId("stale-data-line")).toBeNull();

    failing = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: [["leadForm", "openWork"]] });
    });

    // The failed refresh of the loaded empty list is not silent: its own line appears,
    // and its retry repeats the register read.
    const line = await screen.findByTestId("stale-data-line");
    const before = registerReads;
    fireEvent.click(within(line).getByRole("button", { name: "Retry" }));
    await pollUntil(() => {
      expect(registerReads).toBeGreaterThan(before);
    });
  });
});

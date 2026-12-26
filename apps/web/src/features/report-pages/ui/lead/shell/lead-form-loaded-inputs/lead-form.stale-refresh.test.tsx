// @vitest-environment jsdom

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { buildLeadLoadHarness, makeAssignedSection } from "../tests/lead-form-load-test-harness";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";

const navigation = vi.hoisted(() => ({ search: "" }));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(navigation.search),
  usePathname: () => "/reporter/report",
}));

beforeEach(() => {
  navigation.search = "";
  vi.clearAllMocks();
});

function loadedSection() {
  return {
    section: makeReportSectionFixture(),
    readOnly: false,
    canRequestReopen: false,
    publishedLineage: { itemStableIds: [], decisionStableIds: [] },
  };
}

// The first read answers; every read after `fail` rejects.
function failingRead(value: () => unknown) {
  const state = { fail: false };
  const read = () =>
    state.fail ? Promise.reject(new Error("Refresh failed")) : Promise.resolve(value());
  return { state, read };
}

// The lead chose to read the co-authors' records of this report.
function showEveryonesRecords(): void {
  Object.defineProperty(window, "localStorage", {
    value: { getItem: () => "everyone", setItem: () => undefined },
    configurable: true,
  });
}

function refusal(code: string, httpStatus: number): TRPCClientError<never> {
  const error = new TRPCClientError<never>("Refused");
  Object.defineProperty(error, "data", { value: { code, httpStatus }, configurable: true });
  return error;
}

describe("LeadForm stale refresh", () => {
  it.each(["edit", "overview"] as const)(
    "keeps the loaded no-period state under a notice with retry in %s mode",
    async (mode) => {
      const active = failingRead(() => null);
      const { Wrapper, queryClient, activeQuery } = buildLeadLoadHarness({
        activeQueryFn: active.read,
      });
      render(
        <Wrapper>
          <LeadForm mode={mode} />
        </Wrapper>,
      );
      await waitFor(() => {
        expect(queryClient.isFetching()).toBe(0);
      });
      active.state.fail = true;
      await act(async () => {
        await queryClient.invalidateQueries().catch(() => undefined);
      });

      const notice = await screen.findByTestId("stale-data-notice");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      const before = activeQuery.mock.calls.length;
      fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
      await waitFor(() => {
        expect(activeQuery.mock.calls.length).toBeGreaterThan(before);
      });
    },
  );

  it.each([
    // The deck and the form share the read, so the form's notice stands for both.
    { deck: "the lead's own", search: `reportId=${REPORT_ID}`, fails: () => true },
    // Only the deck reads another author's section: its own notice must stay.
    {
      deck: "another author's",
      search: `reportId=${REPORT_ID}&authorId=99999999-9999-4999-8999-999999999999`,
      fails: (input: unknown) => JSON.stringify(input).includes("authorId"),
    },
  ])("shows one notice over $deck slides when their refresh fails", async ({ search, fails }) => {
    navigation.search = search;
    let failing = false;
    const byPeriodRead = vi.fn((input: unknown) =>
      failing && fails(input)
        ? Promise.reject(new Error("Refresh failed"))
        : Promise.resolve(loadedSection()),
    );
    const { Wrapper, queryClient } = buildLeadLoadHarness({ byPeriodQueryFn: byPeriodRead });
    render(
      <Wrapper>
        <LeadForm mode="slides" />
      </Wrapper>,
    );
    await screen.findByTestId("lead-report-form");
    // The deck is fetched apart from the form; its own first read comes after that.
    await waitFor(() => {
      expect(byPeriodRead.mock.calls.some(([input]) => fails(input))).toBe(true);
    });
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });
    failing = true;
    await act(async () => {
      await queryClient.invalidateQueries().catch(() => undefined);
    });

    await screen.findByTestId("stale-data-notice");
    expect(screen.getAllByTestId("stale-data-notice")).toHaveLength(1);
    expect(screen.queryByText("Slides could not load")).not.toBeInTheDocument();
  });

  it("puts a failed refresh of the co-authors' records under the same notice", async () => {
    showEveryonesRecords();
    const content = failingRead(() => []);
    const contentRead = vi.fn(content.read);
    const { Wrapper, queryClient } = buildLeadLoadHarness({
      crossAuthorContentQueryFn: contentRead,
    });
    render(
      <Wrapper>
        <LeadForm mode="edit" />
      </Wrapper>,
    );
    await screen.findByTestId("lead-report-form");
    await waitFor(() => {
      expect(contentRead).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });
    content.state.fail = true;
    await act(async () => {
      await queryClient.invalidateQueries().catch(() => undefined);
    });

    const notice = await screen.findByTestId("stale-data-notice");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    const before = contentRead.mock.calls.length;
    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(contentRead.mock.calls.length).toBeGreaterThan(before);
    });
  });

  it.each([
    ["edit", "lead-report-form"],
    ["overview", "lead-status-overview-page"],
  ] as const)(
    "shows one block in %s when the co-authors' records never loaded",
    async (mode, id) => {
      showEveryonesRecords();
      const contentRead = vi.fn(() => Promise.reject(new Error("Service unavailable")));
      const { Wrapper } = buildLeadLoadHarness({
        assigned: true,
        crossAuthorContentQueryFn: contentRead,
      });
      render(
        <Wrapper>
          <LeadForm mode={mode} />
        </Wrapper>,
      );

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("Failed to load co-owner content");
      expect(screen.getByTestId(id)).toBeInTheDocument();
      expect(toast.error).not.toHaveBeenCalled();
      const before = contentRead.mock.calls.length;
      fireEvent.click(within(alert).getByRole("button"));
      await waitFor(() => {
        expect(contentRead.mock.calls.length).toBeGreaterThan(before);
      });
    },
  );

  it.each(["slides", "edit"] as const)(
    "says that a report behind the link does not exist in %s mode",
    async (mode) => {
      const { Wrapper } = buildLeadLoadHarness({
        byPeriodQueryFn: () => Promise.reject(refusal("NOT_FOUND", 404)),
      });
      render(
        <Wrapper>
          <LeadForm mode={mode} reportId="20000000-0000-4000-8000-000000000002" />
        </Wrapper>,
      );

      expect(
        await screen.findByRole("heading", { level: 1, name: "Report not found" }),
      ).toBeInTheDocument();
      expect(screen.queryByText("Report section unavailable")).not.toBeInTheDocument();
    },
  );

  it("treats a malformed report id as a missing report, not as a failed load", async () => {
    const malformed = () => Promise.reject(refusal("BAD_REQUEST", 400));
    const { Wrapper } = buildLeadLoadHarness({
      byPeriodQueryFn: malformed,
      crossAuthorsQueryFn: malformed,
    });
    render(
      <Wrapper>
        <LeadForm mode="slides" reportId="nonsense" />
      </Wrapper>,
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Report not found" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("covers the form and overview reads with one notice on a lost connection", async () => {
    const section = failingRead(() => ({ ...loadedSection(), section: makeAssignedSection() }));
    const overview = failingRead(() => ({
      current: {
        reportId: REPORT_ID,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: makeAssignedSection(),
      },
      predecessor: { availability: "unavailable", reason: "no_predecessor" },
    }));
    const overviewRead = vi.fn(overview.read);
    const { Wrapper, queryClient, sectionQuery } = buildLeadLoadHarness({
      byPeriodQueryFn: section.read,
      statusOverviewQueryFn: overviewRead,
    });
    render(
      <Wrapper>
        <LeadForm mode="overview" />
      </Wrapper>,
    );
    await screen.findByTestId("lead-status-overview-page");
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });
    section.state.fail = true;
    overview.state.fail = true;
    await act(async () => {
      await queryClient.invalidateQueries().catch(() => undefined);
    });

    const notice = await screen.findByTestId("stale-data-notice");
    expect(screen.getAllByTestId("stale-data-notice")).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const sectionReads = sectionQuery.mock.calls.length;
    const overviewReads = overviewRead.mock.calls.length;
    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(sectionQuery.mock.calls.length).toBeGreaterThan(sectionReads);
      expect(overviewRead.mock.calls.length).toBeGreaterThan(overviewReads);
    });
  });
});

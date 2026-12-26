// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  queueActivity,
  queueLeadId,
  queueReport,
  queueSection,
} from "../../model/dashboard-queue.fixtures";
import { DashboardContent, type DashboardContentProps } from "../dashboard-content";

const state = vi.hoisted(() => ({
  requests: [] as unknown[],
  requestsFailed: false,
  mutate: vi.fn(),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useQuery: () => ({ data: { count: state.requests.length } }),
  useInfiniteQuery: () => ({
    data: state.requestsFailed
      ? undefined
      : { pages: [{ items: state.requests, nextCursor: null }] },
    isPending: false,
    isError: state.requestsFailed,
    error: new Error("requests failed"),
    refetch: vi.fn(() => Promise.resolve()),
  }),
  useMutation: () => ({ isPending: false, mutate: state.mutate }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("../../../../shared/lib/trpc/trpc-context", () => {
  const options = { queryOptions: () => ({}), mutationOptions: () => ({}) };
  return {
    useTRPC: () => ({
      admin: {
        listReopenRequests: { infiniteQueryOptions: () => ({}) },
        pendingReopenCount: options,
        respondReopenRequest: options,
      },
      reminders: { dispatchPending: options },
      leadForm: { revoke: options },
    }),
  };
});

const DAY_MS = 86_400_000;
const ready = {
  error: null,
  isError: false,
  retry: vi.fn(),
  stalled: false,
  updatedAt: 0,
  isFetching: false,
};
const failed = { ...ready, error: new Error("offline"), isError: true };

function weekReport(deadlineInDays = 2): WeeklyReportReadModel {
  return {
    ...queueReport([
      queueSection(queueLeadId(1), "Anna Lead", { status: "submitted", canReview: true }),
      queueSection(queueLeadId(2), "Boris Lead", { status: "submitted", canReview: true }),
      queueSection(queueLeadId(3), "Clara Lead", "draft"),
    ]),
    deadline: new Date(Date.now() + deadlineInDays * DAY_MS),
  };
}

function page(overrides: Partial<DashboardContentProps> = {}) {
  return (
    <DashboardContent
      organizationName="Organization"
      weeklyReport={weekReport()}
      weeklyState={ready}
      review={[]}
      reviewState={ready}
      activity={queueActivity([])}
      activityState={ready}
      revokeAllPending={false}
      onRevokeAll={vi.fn()}
      onRefreshDashboard={vi.fn()}
      queueHref="/head/dashboard?queue=pending"
      risksHref="/head/dashboard?risks=1"
      {...overrides}
    />
  );
}

const request = {
  id: "request-1",
  reason: "A figure is wrong",
  createdAt: "2026-07-16T09:00:00.000Z",
  requestedBy: { id: queueLeadId(1), name: "Anna Lead" },
  report: {
    id: queueReport([]).reportId,
    periodStart: "2026-07-13T00:00:00.000Z",
    periodEnd: "2026-07-19T23:59:59.000Z",
    weekLabel: "Week 29",
  },
};

beforeEach(() => {
  state.requests = [];
  state.requestsFailed = false;
  state.mutate.mockClear();
});

describe("head week page", () => {
  it("groups the queue by what is left to do", () => {
    render(page());

    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "Sent, not reviewed: 2",
      "Still in progress: 1",
    ]);
  });

  it("names the first lead to review in the main action and leads where the row does", () => {
    render(page());

    const [first] = screen.getAllByTestId("lead-queue-row");
    if (!first) throw new Error("expected a queue row");
    const rowLink = within(first).getByRole("link", { name: /^Review/ });
    const main = screen.getByRole("link", { name: /^Review: / });
    expect(main).toHaveAttribute("href", rowLink.getAttribute("href"));
    expect(first).toHaveTextContent(
      main.textContent.replace("Review: ", "").replace("\u00A0", " "),
    );
  });

  it("has no main action when nobody waits for review", () => {
    render(page({ weeklyReport: queueReport([queueSection(queueLeadId(3), "Clara", "draft")]) }));

    expect(screen.queryByRole("link", { name: /^Review: / })).toBeNull();
  });

  it("says the deadline is ahead, or overdue with its moment", () => {
    const { rerender } = render(page());
    expect(screen.getByTestId("dashboard-deadline")).toHaveTextContent(/^Due in /);

    rerender(page({ weeklyReport: weekReport(-1) }));
    const overdue = screen.getByTestId("dashboard-deadline");
    expect(overdue).toHaveTextContent(/^Overdue: /);
    expect(overdue).toHaveClass("text-[var(--color-destructive-emphasis)]");
  });

  it("leads the returns figure to the request and sends the answer", () => {
    state.requests = [request];
    render(page());

    const figure = screen.getByRole("link", { name: /return/ });
    const target = figure.getAttribute("href")?.slice(1) ?? "";
    const block = document.getElementById(target);
    if (!block) throw new Error("expected the requests block");
    expect(block).toHaveTextContent("A figure is wrong");

    fireEvent.click(within(block).getByRole("button", { name: "Respond" }));
    fireEvent.change(within(block).getByRole("textbox"), { target: { value: "Go on" } });
    fireEvent.click(within(block).getByRole("button", { name: "Approve" }));
    expect(state.mutate).toHaveBeenCalledWith({
      id: "request-1",
      decision: "approved",
      note: "Go on",
    });
  });

  it("asks to open the rest of the issues through the address state", () => {
    const onRisksExpandedChange = vi.fn();
    const escalations = [1, 2, 3, 4].map((index) => ({
      type: "blocked" as const,
      productId: `50000000-0000-4000-8000-00000000000${index}`,
      productName: `Product ${index}`,
      stageName: "Testing",
      authorId: queueLeadId(1),
      leadName: "Anna Lead",
      description: `Reason ${index}`,
    }));
    const weeklyReport = { ...weekReport(), escalations };
    const { rerender } = render(page({ weeklyReport, onRisksExpandedChange }));

    fireEvent.click(screen.getByRole("button", { name: "All 4 issues" }));
    expect(onRisksExpandedChange).toHaveBeenCalledWith(true);
    rerender(page({ weeklyReport, onRisksExpandedChange, risksExpanded: true }));
    expect(screen.getByText("Reason 4")).toBeVisible();
  });

  it("keeps zero figures calm and hides the urgent card with nothing in it", () => {
    render(page());

    for (const word of ["blockers", "risks", "returns"]) {
      expect(screen.getByText(word).closest("a")).toBeNull();
    }
    const card = screen.getByRole("heading", { name: "Urgent" }).parentElement?.parentElement;
    expect(card).toHaveClass("not-has-[li,[role=status],[role=alert]]:hidden");
    expect(card?.querySelector("li, [role=status], [role=alert]")).toBeNull();
  });

  it("shows every block as loading until the week arrives", () => {
    render(page({ weeklyReport: undefined }));

    for (const block of ["kpi", "blocked", "leads"]) {
      expect(screen.getByTestId(`dashboard-${block}-loading`)).toBeInTheDocument();
    }
  });

  it("reports a failed week in each block that reads it", () => {
    render(page({ weeklyReport: undefined, weeklyState: failed }));

    for (const block of ["kpi", "blocked", "leads"]) {
      expect(screen.getByTestId(`dashboard-${block}-error`)).toBeVisible();
    }
  });

  it("reports failed review and activity sources inside the queue", () => {
    render(page({ review: undefined, reviewState: failed, activityState: failed }));

    expect(screen.getByTestId("dashboard-review-error")).toBeVisible();
    expect(screen.getByTestId("dashboard-activity-error")).toBeVisible();
  });

  it("reports failed return requests inside the urgent card", () => {
    state.requestsFailed = true;
    render(page());

    expect(screen.getByTestId("reopen-requests-error")).toBeVisible();
  });
});

it("links weekly changes to the dashboard period rather than today's date", () => {
  render(page());
  expect(screen.getByRole("link", { name: "Changes this week" })).toHaveAttribute(
    "href",
    "/reports/trends?periodTo=2026-07-19",
  );
});

it("reserves a phone touch target below the figures on the heading side", () => {
  render(page());
  const link = screen.getByRole("link", { name: "Changes this week" });
  expect(link).not.toHaveClass("md:-my-4");
  expect(link.parentElement).toHaveClass("md:gap-2");
  expect(link.parentElement?.parentElement).toHaveClass("md:gap-4");
  expect(link).not.toHaveClass("-mt-3");
  expect(link).not.toHaveClass("-mb-[var(--touch-target-min)]");
  expect(link).toHaveClass(
    "max-md:min-h-[var(--touch-target-min)]",
    "self-start",
    "max-md:mb-1",
    "max-md:items-center",
    "md:self-end",
  );
});

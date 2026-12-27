// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionState } from "../../../../shared/lib/auth/session-provider";
import {
  queueActivity,
  queueActivityRow,
  queueLeadId,
  queueReport,
  queueSection,
} from "../../model/dashboard-queue.fixtures";

interface ReopenRequestItem {
  readonly requestedBy: { readonly id: string; readonly name: string };
  readonly report: { readonly id: string };
}

const reopenState: { items: ReopenRequestItem[] } = vi.hoisted(() => ({
  items: [],
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: { count: 0 } }),
  useMutation: () => ({ isPending: false, mutate: vi.fn() }),
  useInfiniteQuery: () => ({
    data: { pages: [{ items: reopenState.items, nextCursor: null }] },
  }),
}));
vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    reminders: { dispatchPending: { mutationOptions: () => ({}) } },
    admin: {
      pendingReopenCount: { queryOptions: () => ({ queryKey: ["admin.pendingReopenCount"] }) },
      listReopenRequests: {
        infiniteQueryOptions: () => ({ queryKey: ["admin.listReopenRequests"] }),
      },
    },
  }),
}));
vi.mock("../reopen-requests-card/reopen-requests-card", () => ({
  ReopenRequestsCard: () => null,
}));
vi.mock("../dashboard-revoke-all-control", () => ({
  DashboardRevokeAllControl: () => null,
}));
vi.mock("../alert-bar", () => ({
  AlertBar: () => null,
}));

import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { DashboardContent } from "../dashboard-content";

const READY_STATE = {
  error: null,
  isError: false,
  retry: vi.fn(),
  stalled: false,
  updatedAt: 0,
  isFetching: false,
};

interface BlockedEscalation {
  readonly type: "blocked";
  readonly productId: string;
  readonly productName: string;
  readonly stageName: string;
  readonly authorId: string;
  readonly leadName: string;
  readonly description: string;
}

function escalation(index: number): BlockedEscalation {
  return {
    type: "blocked",
    productId: `50000000-0000-4000-8000-00000000000${index}`,
    productName: `Product ${index}`,
    stageName: "Testing",
    authorId: queueLeadId(1),
    leadName: "Dana",
    description: `Reason ${index}`,
  };
}

function reportWithIssues(escalationCount = 4) {
  return {
    ...queueReport([
      queueSection(queueLeadId(1), "Dana", "draft"),
      queueSection(queueLeadId(2), "Sam", "submitted"),
    ]),
    activeDeadlineReminderRuleId: null,
    escalations: Array.from({ length: escalationCount }, (_, index) => escalation(index + 1)),
  };
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

function contentFor(options: {
  readonly queueFilter?: "pending" | null;
  readonly risksExpanded?: boolean;
  readonly reviewPending?: boolean;
  readonly reviewError?: boolean;
  readonly activityPending?: boolean;
  readonly escalations?: number;
  readonly session?: SessionState;
  readonly weeklyReport?: WeeklyReportReadModel;
  readonly weeklyUpdatedAt?: number | undefined;
  readonly reviewUpdatedAt?: number | undefined;
  readonly activityUpdatedAt?: number | undefined;
  readonly activityRows?: Parameters<typeof queueActivity>[0] | undefined;
}) {
  const weeklyState = { ...READY_STATE, updatedAt: options.weeklyUpdatedAt ?? 0 };
  const reviewState = {
    ...READY_STATE,
    updatedAt: options.reviewUpdatedAt ?? 0,
    isError: options.reviewError ?? false,
  };
  const activityState = { ...READY_STATE, updatedAt: options.activityUpdatedAt ?? 0 };
  const content = (
    <DashboardContent
      organizationName="Organization"
      weeklyReport={options.weeklyReport ?? reportWithIssues(options.escalations)}
      weeklyState={weeklyState}
      review={options.reviewPending ? undefined : []}
      reviewState={reviewState}
      activity={options.activityPending ? undefined : queueActivity(options.activityRows ?? [])}
      activityState={activityState}
      revokeAllPending={false}
      onRevokeAll={vi.fn()}
      onRefreshDashboard={vi.fn()}
      queueFilter={options.queueFilter ?? null}
      queueHref={options.queueFilter ? "/head/dashboard" : "/head/dashboard?queue=pending"}
      risksExpanded={options.risksExpanded ?? false}
      risksHref="/head/dashboard?risks=1"
      onRisksExpandedChange={vi.fn()}
    />
  );
  return options.session ? (
    <SessionContext.Provider value={options.session}>{content}</SessionContext.Provider>
  ) : (
    content
  );
}

function renderContent(options: Parameters<typeof contentFor>[0]) {
  return render(contentFor(options));
}

function submissionsLink() {
  return within(screen.getByRole("region", { name: /^Reporter submissions:/ })).getByRole("link");
}

function timedReport(editTime: Date): {
  readonly report: ReturnType<typeof queueReport>;
  readonly leadId: string;
  readonly editTime: Date;
} {
  const leadId = queueLeadId(1);
  return {
    leadId,
    editTime,
    report: queueReport([queueSection(leadId, "Dana Draft", "draft")]),
  };
}

describe("DashboardContent URL-driven views", () => {
  beforeEach(() => {
    reopenState.items = [];
  });

  it("reads figures, urgent issues and the queue in this order on every width", () => {
    renderContent({});

    const figures = screen.getByRole("region", { name: /^Reporter submissions:/ });
    const urgent = screen.getByRole("region", { name: "Urgent" });
    const queue = screen.getByRole("heading", { name: "Review queue" });
    expect(figures.compareDocumentPosition(urgent)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(urgent.compareDocumentPosition(queue)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("focuses an available queue even after a background error", () => {
    const { rerender } = renderContent({ reviewError: true });
    const heading = screen.getByRole("heading", { name: "Review queue" });
    const scroll = vi.fn();
    heading.scrollIntoView = scroll;
    fireEvent.click(submissionsLink());
    rerender(contentFor({ queueFilter: "pending", reviewError: true }));
    expect(heading).toHaveFocus();
    expect(scroll).toHaveBeenCalledOnce();
  });

  it("waits for the tile's queue and leaves later focus alone on refresh", () => {
    const { rerender } = renderContent({ reviewPending: true });
    const heading = screen.getByRole("heading", { name: "Review queue" });
    const scroll = vi.fn();
    heading.scrollIntoView = scroll;
    fireEvent.click(submissionsLink());
    rerender(contentFor({ queueFilter: "pending", reviewPending: true }));
    expect(heading).not.toHaveFocus();
    expect(scroll).not.toHaveBeenCalled();
    rerender(contentFor({ queueFilter: "pending" }));
    expect(heading).toHaveFocus();
    expect(scroll).toHaveBeenCalledOnce();
    const toggle = screen.getByRole("link", { name: "Show all" });
    toggle.focus();
    rerender(contentFor({ queueFilter: "pending", activityPending: true }));
    rerender(contentFor({ queueFilter: "pending", activityUpdatedAt: 1 }));
    expect(toggle).toHaveFocus();
    expect(scroll).toHaveBeenCalledOnce();
  });

  it.each(["focus", "error", "report"] as const)(
    "drops a pending tile jump on a change of %s",
    (reason) => {
      const { rerender } = renderContent({ reviewPending: true });
      const heading = screen.getByRole("heading", { name: "Review queue" });
      const scroll = vi.fn();
      heading.scrollIntoView = scroll;
      submissionsLink().focus();
      fireEvent.click(submissionsLink());
      rerender(contentFor({ queueFilter: "pending", reviewPending: true }));
      const toggle = screen.getByRole("link", { name: "Show all" });
      if (reason === "focus") toggle.focus();
      if (reason === "error")
        rerender(contentFor({ queueFilter: "pending", reviewPending: true, reviewError: true }));
      const report = reportWithIssues();
      const weeklyReport =
        reason === "report"
          ? { ...report, reportId: "22222222-2222-4222-8222-aaaaaaaaaaaa" }
          : report;
      rerender(contentFor({ queueFilter: "pending", weeklyReport }));
      expect(screen.getByRole("heading", { name: "Review queue" })).not.toHaveFocus();
      expect(scroll).not.toHaveBeenCalled();
      if (reason === "focus") expect(toggle).toHaveFocus();
    },
  );

  it("keeps the tile request when the same queue loads before the URL changes", () => {
    const { rerender } = renderContent({ reviewPending: true });
    const heading = screen.getByRole("heading", { name: "Review queue" });
    const scroll = vi.fn();
    heading.scrollIntoView = scroll;
    fireEvent.click(submissionsLink());
    rerender(contentFor({}));
    expect(scroll).not.toHaveBeenCalled();
    rerender(contentFor({ queueFilter: "pending" }));
    expect(heading).toHaveFocus();
    expect(scroll).toHaveBeenCalledOnce();
  });

  it("leaves the queue switch focused and ignores filter changes from history", () => {
    const { rerender } = renderContent({});
    const heading = screen.getByRole("heading", { name: "Review queue" });
    const scroll = vi.fn();
    heading.scrollIntoView = scroll;
    const toggle = screen.getByRole("link", { name: "Show awaiting reports" });
    toggle.focus();
    fireEvent.click(toggle);
    rerender(contentFor({ queueFilter: "pending" }));
    expect(screen.getByRole("link", { name: "Show all" })).toHaveFocus();
    fireEvent.click(toggle);
    rerender(contentFor({}));
    submissionsLink().focus();
    rerender(contentFor({ queueFilter: "pending" }));
    expect(submissionsLink()).toHaveFocus();
    expect(scroll).not.toHaveBeenCalled();
  });

  it("focuses the filtered queue heading after the missing-report filter settles", async () => {
    const { rerender } = renderContent({});
    const heading = screen.getByRole("heading", { name: "Review queue" });
    expect(heading).not.toHaveFocus();
    const scrollIntoView = vi.fn();
    heading.scrollIntoView = scrollIntoView;
    fireEvent.click(submissionsLink());
    rerender(
      <DashboardContent
        organizationName="Organization"
        weeklyReport={reportWithIssues()}
        weeklyState={READY_STATE}
        review={[]}
        reviewState={READY_STATE}
        activity={queueActivity([])}
        activityState={READY_STATE}
        revokeAllPending={false}
        onRevokeAll={vi.fn()}
        onRefreshDashboard={vi.fn()}
        queueFilter="pending"
        queueHref="/head/dashboard"
        risksExpanded={false}
        risksHref="/head/dashboard?risks=1"
        onRisksExpandedChange={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "auto" });
    expect(screen.getAllByTestId("lead-queue-row")).toHaveLength(1);
    expect(screen.getByText("Showing reporters awaiting a report: 1 of 2")).toBeVisible();
  });

  it("filters the queue, marks reopen requests, and expands the blocked block", () => {
    const openWeek = { id: queueReport([]).reportId };
    reopenState.items = [{ requestedBy: { id: queueLeadId(1), name: "Dana" }, report: openWeek }];
    renderContent({ queueFilter: "pending", risksExpanded: true });

    const queueRows = screen.getAllByTestId("lead-queue-row");
    expect(queueRows).toHaveLength(1);
    expect(queueRows[0]).toHaveTextContent("Dana");
    expect(screen.queryByText("Sam")).not.toBeInTheDocument();
    expect(screen.getByText("Showing reporters awaiting a report: 1 of 2")).toBeVisible();
    expect(screen.getByRole("link", { name: "Show all" })).toHaveAttribute(
      "href",
      "/head/dashboard",
    );
    expect(screen.getByText("Requests reopen")).toBeVisible();
    const submissions = screen.getByRole("region", { name: /^Reporter submissions:/ });
    expect(submissions).toHaveTextContent("sent in my group; whole organization 1 of 5");

    expect(screen.getByText("Reason 4")).toBeVisible();
    expect(screen.getByRole("button", { name: "Collapse" })).toBeVisible();
  });

  it("previews the first three blockers and keeps every reporter without a filter", () => {
    renderContent({});

    expect(screen.getAllByTestId("lead-queue-row")).toHaveLength(2);
    expect(screen.getByText("Sam")).toBeVisible();
    expect(screen.getByText("Reason 1")).toBeVisible();
    expect(screen.getByText("Reason 2")).toBeVisible();
    expect(screen.getByText("Reason 3")).toBeVisible();
    expect(screen.queryByText("Reason 4")).not.toBeInTheDocument();
    expect(screen.queryByText("Requests reopen")).not.toBeInTheDocument();
    const block = screen.getByRole("region", { name: "Urgent" });
    expect(within(block).getByRole("button", { name: "All 4 issues" })).toBeVisible();
    expect(screen.getByRole("link", { name: /blockers/ })).toHaveAttribute(
      "href",
      "/head/dashboard?risks=1",
    );
  });

  it("scrolls to and focuses the blocked block from the risks card", async () => {
    const scrollIntoView = vi.fn();
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      renderContent({});

      fireEvent.click(screen.getByRole("link", { name: /blockers/ }));

      const block = screen.getByRole("region", { name: "Urgent" });
      await waitFor(() => {
        expect(block).toHaveFocus();
      });
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", original);
      else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });

  it("keeps the blocker and risk figures static without links at zero records", () => {
    renderContent({ escalations: 0 });

    expect(screen.queryByRole("link", { name: /blocker|risk/ })).toBeNull();
    expect(screen.getAllByText(/^none/)).toHaveLength(2);
    expect(screen.queryByRole("region", { name: "Urgent" })).toBeNull();
  });

  it("hides the group count while group data has not arrived", () => {
    renderContent({ reviewPending: true });

    const submissions = screen.getByRole("region", {
      name: "Reporter submissions: whole organization 1\u00A0of\u00A05",
    });
    expect(submissions).toHaveTextContent("1 of 5");
    expect(submissions).not.toHaveTextContent("my group");
    expect(submissions).not.toHaveTextContent("awaiting");
  });

  it("hides the group count while activity data has not arrived", () => {
    renderContent({ activityPending: true });

    const submissions = screen.getByRole("region", {
      name: "Reporter submissions: whole organization 1\u00A0of\u00A05",
    });
    expect(submissions).not.toHaveTextContent("my group");
  });

  it("shows only the whole-organization count for an admin without a group", () => {
    renderContent({
      session: {
        user: {
          id: "admin-user",
          name: "Admin User",
          email: "admin@example.test",
          role: "admin",
        },
        organization: null,
        isLoading: false,
        isAuthenticated: true,
      },
    });

    const submissions = screen.getByRole("region", {
      name: "Reporter submissions: whole organization 1\u00A0of\u00A05",
    });
    expect(submissions).toHaveTextContent("1 of 5");
    expect(submissions).not.toHaveTextContent("my group");
    const badge = screen.getByRole("heading", { name: "Review queue" }).nextElementSibling;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected count badge");
    expect(badge).toHaveTextContent("organization: 5 reporters");
    expect(badge).not.toHaveTextContent("my group");
  });

  it("hides the group count while session group data is still loading", () => {
    renderContent({
      session: {
        user: null,
        organization: null,
        isLoading: true,
        isAuthenticated: false,
      },
    });

    const submissions = screen.getByRole("region", {
      name: "Reporter submissions: whole organization 1\u00A0of\u00A05",
    });
    expect(submissions).not.toHaveTextContent("my group");
  });

  it("shows relative edit time from the current clock after hydration even when the weekly report loaded an hour ago", () => {
    const now = Date.now();
    const { report, leadId, editTime } = timedReport(new Date(now - 20 * MINUTE_MS));
    renderContent({
      weeklyReport: report,
      weeklyUpdatedAt: now - HOUR_MS,
      reviewUpdatedAt: now,
      activityUpdatedAt: now,
      activityRows: [queueActivityRow(leadId, "Dana Draft", { content: 1, lastEditAt: editTime })],
    });

    expect(screen.getByText("edited 20 min ago")).toBeVisible();
    expect(screen.queryByText("edited just now")).not.toBeInTheDocument();
  });

  it("uses the newest of the three query update times for the first server render", () => {
    const { report, leadId, editTime } = timedReport(new Date("2026-07-16T11:20:00.000Z"));
    const props = {
      organizationName: "Organization",
      weeklyReport: report,
      weeklyState: { ...READY_STATE, updatedAt: editTime.getTime() - HOUR_MS },
      review: [],
      reviewState: { ...READY_STATE, updatedAt: editTime.getTime() + 20 * MINUTE_MS },
      activity: queueActivity([
        queueActivityRow(leadId, "Dana Draft", { content: 1, lastEditAt: editTime }),
      ]),
      activityState: { ...READY_STATE, updatedAt: editTime.getTime() + 10 * MINUTE_MS },
      revokeAllPending: false,
      onRevokeAll: vi.fn(),
      onRefreshDashboard: vi.fn(),
    };
    const html = renderToStaticMarkup(<DashboardContent {...props} />);

    expect(html).toContain("edited 20 min ago");
    expect(html).not.toContain("edited just now");
  });

  it("claims nothing about reporters while the filtered queue has not loaded", () => {
    const submittedOnly = reportWithIssues(0);
    const filtered = {
      ...submittedOnly,
      leadSections: [queueSection(queueLeadId(2), "Sam", "submitted")],
    };
    const { rerender } = renderContent({
      queueFilter: "pending",
      reviewPending: true,
      weeklyReport: filtered,
    });

    expect(screen.queryByText("No reporters in the current period.")).toBeNull();
    expect(screen.queryByText("Every reporter in my group has submitted.")).toBeNull();

    rerender(
      <DashboardContent
        organizationName="Organization"
        weeklyReport={filtered}
        weeklyState={READY_STATE}
        review={[]}
        reviewState={READY_STATE}
        activity={queueActivity([])}
        activityState={READY_STATE}
        revokeAllPending={false}
        onRevokeAll={vi.fn()}
        onRefreshDashboard={vi.fn()}
        queueFilter="pending"
        queueHref="/head/dashboard"
        risksExpanded={false}
        risksHref="/head/dashboard?risks=1"
        onRisksExpandedChange={vi.fn()}
      />,
    );
    expect(screen.getByText("Every reporter in my group has submitted.")).toBeVisible();
  });
});

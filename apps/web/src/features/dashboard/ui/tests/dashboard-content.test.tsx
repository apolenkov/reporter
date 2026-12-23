// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionState } from "../../../../shared/lib/auth/session-provider";
import {
  queueActivity,
  queueLeadId,
  queueReport,
  queueSection,
} from "../../model/dashboard-queue.fixtures";

interface ReopenRequestItem {
  readonly requestedBy: { readonly id: string };
}

const reopenState: { items: ReopenRequestItem[] } = vi.hoisted(() => ({
  items: [],
}));

vi.mock("@tanstack/react-query", () => ({
  useInfiniteQuery: () => ({
    data: { pages: [{ items: reopenState.items, nextCursor: null }] },
  }),
}));
vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    admin: {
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

function renderContent(options: {
  readonly queueFilter?: "pending" | null;
  readonly risksExpanded?: boolean;
  readonly reviewPending?: boolean;
  readonly activityPending?: boolean;
  readonly escalations?: number;
  readonly session?: SessionState;
  readonly weeklyReport?: ReturnType<typeof reportWithIssues>;
}) {
  const content = (
    <DashboardContent
      organizationName="Organization"
      weeklyReport={options.weeklyReport ?? reportWithIssues(options.escalations)}
      weeklyState={READY_STATE}
      review={options.reviewPending ? undefined : []}
      reviewState={READY_STATE}
      activity={options.activityPending ? undefined : queueActivity([])}
      activityState={READY_STATE}
      revokeAllPending={false}
      onRevokeAll={vi.fn()}
      onRefreshDashboard={vi.fn()}
      queueFilter={options.queueFilter ?? null}
      queueHref="/head/dashboard"
      risksExpanded={options.risksExpanded ?? false}
      risksHref="/head/dashboard?risks=1"
      onRisksExpandedChange={vi.fn()}
    />
  );
  return render(
    options.session ? (
      <SessionContext.Provider value={options.session}>{content}</SessionContext.Provider>
    ) : (
      content
    ),
  );
}

describe("DashboardContent URL-driven views", () => {
  beforeEach(() => {
    reopenState.items = [];
  });

  it("filters the queue, marks reopen requests, and expands the blocked block", () => {
    reopenState.items = [{ requestedBy: { id: queueLeadId(1) } }];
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
    const submissions = screen.getByRole("region", { name: /^Lead reports:/ });
    expect(submissions).toHaveTextContent("My group 1 of 2 · whole organization 1 of 5");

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
    const block = screen.getByRole("region", { name: "Blocked & At Risk" });
    expect(within(block).getByRole("button", { name: "Show 1 more issue" })).toBeVisible();
    expect(screen.getByRole("link", { name: /Risks & Blockers/ })).toHaveAttribute(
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

      fireEvent.click(screen.getByRole("link", { name: /Risks & Blockers/ }));

      const block = screen.getByRole("region", { name: "Blocked & At Risk" });
      await waitFor(() => expect(block).toHaveFocus());
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", original);
      else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });

  it("renders the risks card static without links at zero records", () => {
    renderContent({ escalations: 0 });

    const risks = screen.getByRole("region", { name: /^Risks:/ });
    expect(within(risks).queryByRole("link")).toBeNull();
    expect(risks.querySelector("[aria-expanded]")).toBeNull();
  });

  it("hides the group count while group data has not arrived", () => {
    renderContent({ reviewPending: true });

    const submissions = screen.getByRole("region", {
      name: "Lead reports: whole organization 1 of 5",
    });
    expect(submissions).toHaveTextContent("whole organization 1 of 5");
    expect(submissions).not.toHaveTextContent("My group");
    expect(submissions).not.toHaveTextContent("awaiting");
  });

  it("hides the group count while activity data has not arrived", () => {
    renderContent({ activityPending: true });

    const submissions = screen.getByRole("region", {
      name: "Lead reports: whole organization 1 of 5",
    });
    expect(submissions).not.toHaveTextContent("My group");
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
      name: "Lead reports: whole organization 1 of 5",
    });
    expect(submissions).toHaveTextContent("whole organization 1 of 5");
    expect(submissions).not.toHaveTextContent("My group");
    const badge = screen.getByRole("heading", { name: "Review queue" }).nextElementSibling;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected count badge");
    expect(badge).toHaveTextContent("whole organization: 5 reporters");
    expect(badge).not.toHaveTextContent("My group");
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
      name: "Lead reports: whole organization 1 of 5",
    });
    expect(submissions).not.toHaveTextContent("My group");
  });

  it("shows the previous empty state while the filtered queue has not loaded", () => {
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

    expect(screen.getByText("No reporters in the current period.")).toBeVisible();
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

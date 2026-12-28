import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { LeadInfo } from "../../model/dashboard";
import { QueueFilterNotice } from "../dashboard-parts/queue-heading-chrome";
import { LeadSummaryTable } from "./lead-summary-table";

vi.mock("./lead-queue-actions", async () => {
  const { primaryAction } = await import("../../model/dashboard-leads");
  const actionLabels = {
    review: "Review",
    open: "Open",
    remind: "Remind",
    none: "Read only",
  } as const;
  return {
    LeadPrimaryAction: ({ lead }: { lead: LeadInfo }) => (
      <button type="button">{actionLabels[primaryAction(lead)]}</button>
    ),
    LeadSecondaryActions: () => <button type="button">Secondary action</button>,
  };
});

function makeLead(overrides: Partial<LeadInfo> = {}): LeadInfo {
  return {
    id: "20000000-0000-4000-8000-000000000001",
    initials: "AL",
    name: "Alice Lead",
    role: "lead",
    status: "draft",
    trafficLights: [{ status: "at-risk", icon: "!" }],
    signal: "at-risk",
    requestsReopen: false,
    deadlinePassed: false,
    missedDays: null,
    lateDays: null,
    lastEditAt: new Date(),
    submittedAt: null,
    isStale: false,
    isCurrentUser: false,
    productCount: 2,
    reportContentCount: 3,
    currentItemCount: 2,
    nextItemCount: 1,
    riskCount: 1,
    decisionCount: 1,
    priorityCount: 1,
    activityCount: 2,
    submittedAtLabel: null,
    reportSectionId: "30000000-0000-4000-8000-000000000001",
    version: 2,
    reviews: [],
    reviewState: "none",
    reviewLabel: "Not reviewed",
    attentionLabel: "At risk",
    markedProducts: [],
    actions: {
      canOpen: true,
      canRemind: true,
      canReview: false,
      canRequestChanges: false,
      canRevoke: false,
    },
    priority: "active",
    ...overrides,
    reminderRuleId:
      overrides.reminderRuleId === undefined
        ? "40000000-0000-4000-8000-000000000001"
        : overrides.reminderRuleId,
  };
}

function leadRow(name: string): HTMLElement {
  const row = screen.getByText(name).closest("li");
  if (!row) throw new Error(`No queue row found for ${name}`);
  return row;
}

describe("LeadSummaryTable action queue", () => {
  it.each([
    ["submitted", "awaiting", "Awaiting review"],
    ["draft", "changes-requested", "Changes requested"],
  ] as const)(
    "notes the review state of a %s section in review state %s",
    (status, reviewState, reviewLabel) => {
      render(
        <LeadSummaryTable
          leads={[makeLead({ status, reviewState, reviewLabel })]}
          reportId="10000000-0000-4000-8000-000000000001"
          onMutated={vi.fn()}
        />,
      );
      expect(within(leadRow("Alice Lead")).getByText(reviewLabel)).toBeVisible();
    },
  );

  it("renders one compact row with identity, state, freshness, attention, and primary action", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Review queue" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Still in progress: 1" })).toBeVisible();
    const row = leadRow("Alice Lead");
    expect(within(row).queryByText("Lead")).toBeNull();
    expect(within(row).queryByText("Not reviewed")).toBeNull();
    expect(within(row).getByText("5 records")).toBeVisible();
    expect(within(row).getByText("At risk")).toBeVisible();
    expect(within(row).getByRole("button", { name: "Open" })).toBeVisible();
    expect(within(row).queryByText("Products")).not.toBeInTheDocument();
  });

  it("names the author role only when the row is not a lead", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead({ name: "Heidi Head", role: "head" })]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    expect(within(leadRow("Heidi Head")).getByText("Head")).toBeVisible();
  });

  it("puts records and the action on one last line in a narrow card", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const row = within(leadRow("Alice Lead"));
    const status = row.getByText("At risk").closest("[data-signal]")?.parentElement?.parentElement;
    expect(status).toHaveClass("@max-[60rem]:basis-full", "@[60rem]:contents");
    expect(row.getByText("5 records")).toHaveClass("@max-[60rem]:order-5");
    expect(row.getByRole("button", { name: "Open" }).parentElement).toHaveClass(
      "@max-[60rem]:order-6",
      "@max-[60rem]:ml-auto",
    );
  });

  it.each([
    { layout: "flex", first: "Details for Alice Lead", second: "Open" },
    { layout: "grid", first: "Open", second: "Details for Alice Lead" },
  ])(
    "follows the $layout action layout in both keyboard directions",
    async ({ layout, first, second }) => {
      const style = document.createElement("style");
      style.textContent = `[data-testid="lead-queue-row"] > div { display: ${layout}; }`;
      document.head.append(style);
      try {
        render(
          <LeadSummaryTable
            leads={[makeLead()]}
            reportId="10000000-0000-4000-8000-000000000001"
            onMutated={vi.fn()}
          />,
        );
        const firstButton = screen.getByRole("button", { name: first });
        const secondButton = screen.getByRole("button", { name: second });
        const user = userEvent.setup();
        firstButton.focus();
        await user.tab();
        expect(secondButton).toHaveFocus();
        await user.tab({ shift: true });
        expect(firstButton).toHaveFocus();
      } finally {
        style.remove();
      }
    },
  );

  it("exposes expanded detail through a linked disclosure and preserves toggle focus", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );
    const toggle = screen.getByRole("button", { name: "Details for Alice Lead" });
    expect(toggle).toHaveClass("size-[var(--touch-target-min)]", "shrink-0");
    const detailId = toggle.getAttribute("aria-controls");
    if (!detailId) throw new Error("Disclosure is missing aria-controls");

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("Less details for Alice Lead");
    expect(document.getElementById(detailId)).toBeVisible();
    expect(screen.getByText("Products")).toBeVisible();
    expect(screen.getByText("Activities")).toBeVisible();
    expect(screen.getByText("Not reviewed · 0 verdicts")).toBeVisible();
    expect(within(leadRow("Alice Lead")).getAllByText("At risk")).toHaveLength(1);
    toggle.focus();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAccessibleName("Details for Alice Lead");
    expect(toggle).toHaveFocus();
  });

  it("marks stale open work in words without dimming the row", () => {
    render(
      <LeadSummaryTable
        leads={[
          makeLead({
            id: "20000000-0000-4000-8000-000000000002",
            name: "Stella Stale",
            lastEditAt: null,
            isStale: true,
            priority: "stale",
          }),
        ]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const row = leadRow("Stella Stale");
    expect(row).toHaveClass("min-w-0");
    expect(row.className).not.toContain("opacity");
    expect(row).toHaveAttribute("data-priority", "stale");
    expect(within(row).getByText("No recent edit")).toBeVisible();
    expect(within(row).getByText("Needs attention")).toBeVisible();
  });

  it("shows signal labels with an icon and word", () => {
    render(
      <LeadSummaryTable
        leads={[
          makeLead({ id: "1", name: "Blake Blocked", signal: "blocked" }),
          makeLead({
            id: "2",
            name: "Rita Reopen",
            signal: "no-signal",
            requestsReopen: true,
            deadlinePassed: true,
            missedDays: 3,
          }),
        ]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const blocked = leadRow("Blake Blocked");
    expect(within(blocked).getByText("Blocked")).toBeVisible();
    expect(blocked.querySelector('[data-signal="blocked"] svg')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    const reopen = leadRow("Rita Reopen");
    expect(within(reopen).getByText("No status")).toBeVisible();
    expect(within(reopen).getByText("Requests reopen")).toBeVisible();
    expect(within(reopen).getByText("Missed by 3 days")).toBeVisible();
    expect(reopen.querySelector('[data-attention="reopen-request"] svg')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("labels my group directly and does not explain the gap in a title", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        expectedLeads={3}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const heading = screen.getByRole("heading", { name: "Review queue" });
    const badge = heading.nextElementSibling;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected count badge");
    expect(badge).toHaveTextContent("my group: 1 reporter; organization: 3");
    expect(badge).not.toHaveAttribute("title");
    const nowrapTexts = Array.from(badge.querySelectorAll(".whitespace-nowrap")).map(
      (element) => element.textContent,
    );
    expect(nowrapTexts).toEqual(["1 reporter", "3"]);
  });

  it("keeps the plain count when every expected lead is listed", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        expectedLeads={1}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const badge = screen.getByRole("heading", { name: "Review queue" }).nextElementSibling;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected count badge");
    expect(badge).toHaveTextContent("my group: 1 reporter");
    expect(badge).not.toHaveTextContent(/organization:/);
    expect(badge).not.toHaveAttribute("title");
  });

  it("offers the awaiting-report filter directly beside the unfiltered queue", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
        clearFilterHref="/head/dashboard?queue=pending&risks=1"
      />,
    );

    const queue = screen.getByRole("region", { name: "Review queue" });
    expect(queue).toHaveTextContent("my group: 1 reporter");
    expect(within(queue).queryByText(/Showing all reporters/)).toBeNull();
    const filter = within(queue).getByRole("link", { name: "Show awaiting reports" });
    expect(filter).toHaveAttribute("href", "/head/dashboard?queue=pending&risks=1");
    expect(filter).toHaveAttribute("data-size", "touch");
    filter.focus();
    fireEvent.click(filter);
    expect(filter).toHaveFocus();
    expect(within(queue).getByRole("heading", { name: "Review queue" })).not.toHaveFocus();
  });

  it("filters to awaiting reporters and shows how to clear the filter", () => {
    render(
      <LeadSummaryTable
        leads={[
          makeLead({ id: "1", name: "Dana Draft", status: "draft" }),
          makeLead({ id: "2", name: "Sam Submitted", status: "submitted" }),
        ]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
        awaitingOnly
        clearFilterHref="/head/dashboard"
      />,
    );

    expect(screen.getByText("Dana Draft")).toBeVisible();
    expect(screen.queryByText("Sam Submitted")).not.toBeInTheDocument();
    expect(screen.getByText("Showing reporters awaiting a report: 1 of 2")).toBeVisible();
    const showAll = screen.getByRole("link", { name: "Show all" });
    expect(showAll).toHaveAttribute("href", "/head/dashboard");
    expect(showAll.previousElementSibling).toBeNull();
    expect(showAll.nextElementSibling).toHaveTextContent("Showing reporters awaiting a report");
    expect(showAll.querySelector("[aria-hidden=true]")).toHaveAttribute(
      "data-label",
      "Show awaiting reports",
    );
    expect(showAll).toHaveAttribute("data-size", "touch");
    expect(showAll).toHaveClass("min-h-(--touch-target-min)");
    const badge = screen.getByRole("heading", { name: "Review queue" }).nextElementSibling;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected count badge");
    expect(badge).toHaveTextContent("my group: 2 reporters");
    showAll.focus();
    fireEvent.click(showAll);
    expect(showAll).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Review queue" })).not.toHaveFocus();
  });

  it("shows the marked-products label only when products are marked without a risk", () => {
    const { rerender } = render(
      <LeadSummaryTable
        leads={[
          makeLead({
            markedProducts: [
              { id: "1", name: "Alpha", mark: "red" },
              { id: "2", name: "Beta", mark: "yellow" },
            ],
          }),
        ]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const row = leadRow("Alice Lead");
    const note = within(row).getByText("status without a risk or blocker: 2");
    expect(note).toBeVisible();
    expect(note).toHaveAttribute("data-attention", "marked-products");
    expect(note.closest('[data-slot="badge"]')).toBeNull();

    rerender(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );
    expect(
      within(leadRow("Alice Lead")).queryByText("status without a risk or blocker: 2"),
    ).not.toBeInTheDocument();
  });

  it("names an applied filter without numbers while the queue is not loaded", () => {
    render(
      <QueueFilterNotice awaitingOnly loaded={false} listed={0} total={0} clearHref={undefined} />,
    );
    expect(screen.getByText("Filter: only reporters who have not submitted.")).toBeVisible();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("waits for queue data before offering the filter", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        queueLoaded={false}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
        clearFilterHref="/head/dashboard?queue=pending"
      />,
    );
    expect(screen.queryByRole("link", { name: "Show awaiting reports" })).toBeNull();
  });

  // A failed review or activity read leaves the queue unloaded for good.
  it.each([
    ["no rows", []],
    ["only submitted rows", [makeLead({ status: "submitted" })]],
  ])("keeps the applied filter clearable when a source failed: %s", (_name, leads) => {
    render(
      <LeadSummaryTable
        leads={leads}
        queueLoaded={false}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
        awaitingOnly
        clearFilterHref="/head/dashboard"
      />,
    );
    expect(screen.getByRole("link", { name: "Show all" })).toHaveAttribute(
      "href",
      "/head/dashboard",
    );
    expect(screen.getByText("Filter: only reporters who have not submitted.")).toBeVisible();
    expect(screen.getByText(/No one is listed under this filter/)).toBeVisible();
    expect(screen.queryByText(/Showing \d/)).toBeNull();
    expect(screen.queryByText("Every reporter in my group has submitted.")).toBeNull();
  });

  it("lists the awaiting rows without a count while the queue is not loaded", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        queueLoaded={false}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
        awaitingOnly
        clearFilterHref="/head/dashboard"
      />,
    );
    expect(leadRow("Alice Lead")).toBeVisible();
    expect(screen.getByText("Filter: only reporters who have not submitted.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Show all" })).toBeVisible();
    expect(screen.queryByText(/Showing reporters awaiting a report/)).toBeNull();
    expect(screen.queryByText(/No one is listed under this filter/)).toBeNull();
  });

  it("omits both the count and the pending link when the period has no reporters", () => {
    render(
      <LeadSummaryTable
        leads={[]}
        queueLoaded
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
        clearFilterHref="/head/dashboard?queue=pending"
      />,
    );
    expect(screen.getByText("No reporters in the current period.")).toBeVisible();
    expect(screen.queryByText("Showing all reporters: 0")).toBeNull();
    expect(screen.queryByRole("link", { name: "Show awaiting reports" })).toBeNull();
  });

  it("shows every reporter submitted only for a loaded non-empty queue", () => {
    const submitted = makeLead({ status: "submitted" });
    const props = {
      reportId: "10000000-0000-4000-8000-000000000001",
      onMutated: vi.fn(),
      awaitingOnly: true,
      clearFilterHref: "/head/dashboard",
    };
    const { rerender } = render(<LeadSummaryTable leads={[submitted]} queueLoaded {...props} />);
    expect(screen.getByText("Every reporter in my group has submitted.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Show all" })).toHaveAttribute(
      "href",
      "/head/dashboard",
    );

    rerender(<LeadSummaryTable leads={[submitted]} queueLoaded={false} {...props} />);
    expect(screen.queryByText("No reporters in the current period.")).toBeNull();
    expect(screen.queryByText("Wait for an Admin to add reporters.")).toBeNull();

    rerender(<LeadSummaryTable leads={[]} queueLoaded={false} {...props} />);
    expect(screen.queryByText("No reporters in the current period.")).toBeNull();
    expect(screen.queryByText("Wait for an Admin to add reporters.")).toBeNull();

    rerender(<LeadSummaryTable leads={[]} queueLoaded {...props} />);
    expect(screen.getByText("No reporters in the current period.")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Show all" })).toBeNull();
  });

  it("shows only the whole-organization count when group scope is hidden", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        expectedLeads={3}
        showGroupScope={false}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const badge = screen.getByRole("heading", { name: "Review queue" }).nextElementSibling;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected count badge");
    expect(badge).toHaveTextContent("organization: 3 reporters");
    expect(badge).not.toHaveTextContent("my group");
  });

  it("renders an empty queue without a second roster", () => {
    render(
      <LeadSummaryTable
        leads={[]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    expect(screen.getByText("No reporters in the current period.")).toBeVisible();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { LeadInfo } from "../../model/dashboard";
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
    ["submitted", "none", "Not reviewed"],
    ["draft", "changes-requested", "Changes requested"],
  ] as const)(
    "shows the review pill for a %s section in review state %s",
    (status, reviewState, reviewLabel) => {
      render(
        <LeadSummaryTable
          leads={[makeLead({ status, reviewState, reviewLabel })]}
          reportId="10000000-0000-4000-8000-000000000001"
          onMutated={vi.fn()}
        />,
      );
      // R29: the pill carries the same outline as the status badge beside it.
      expect(within(leadRow("Alice Lead")).getByText(reviewLabel)).toHaveClass(
        "border",
        "text-[var(--color-foreground)]",
      );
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
    expect(
      screen.getByText("One action queue ordered by review need, freshness, and completion."),
    ).toBeVisible();
    const row = leadRow("Alice Lead");
    const summary = row.firstElementChild;
    expect(summary?.className).toContain("minmax(15rem,2fr)");
    expect(within(row).queryByText("Lead")).toBeNull();
    expect(within(row).getByText("In progress")).toBeVisible();
    expect(within(row).queryByText("Not reviewed")).toBeNull();
    expect(within(row).getByText("5 records")).toBeVisible();
    expect(within(row).getByText("At risk")).toBeVisible();
    const primaryAction = within(row).getByRole("button", { name: "Open" });
    expect(primaryAction).toBeVisible();
    expect(primaryAction.parentElement).toHaveClass(
      "w-[var(--dashboard-summary-action-w)]",
      "max-sm:w-full",
      "[&>button]:w-full",
    );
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

  it("puts the primary action and Details side by side below lg", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );

    const toggle = screen.getByRole("button", {
      name: "Details for Alice Lead",
    });
    const actionLine = toggle.parentElement;
    expect(actionLine).toHaveClass("flex", "flex-wrap", "max-lg:w-full", "lg:contents");
    expect(actionLine).toContainElement(
      within(leadRow("Alice Lead")).getByRole("button", { name: "Open" }),
    );
    expect(toggle).toHaveClass("w-fit", "border", "max-sm:w-full", "max-sm:justify-center");
    expect(screen.getByRole("button", { name: "Open" }).parentElement).toHaveClass("max-sm:w-full");
  });

  it("exposes expanded detail through a linked disclosure and preserves toggle focus", () => {
    render(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );
    const toggle = screen.getByRole("button", {
      name: "Details for Alice Lead",
    });
    expect(toggle).toHaveClass("h-[var(--dashboard-action-h)]", "w-fit");
    expect(toggle.querySelector("svg")).toHaveClass("shrink-0");
    const detailId = toggle.getAttribute("aria-controls");
    if (!detailId) throw new Error("Disclosure is missing aria-controls");

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent(/^Details$/);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("Less details for Alice Lead");
    expect(toggle).toHaveTextContent(/^Less$/);
    expect(toggle).toHaveClass("h-[var(--dashboard-action-h)]", "w-fit");
    expect(document.getElementById(detailId)).toBeVisible();
    expect(screen.getByText("Products")).toBeVisible();
    expect(screen.getByText("Activities")).toBeVisible();
    expect(screen.getByText("Not reviewed · 0 verdicts")).toBeVisible();
    toggle.focus();
    expect(toggle).toHaveFocus();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAccessibleName("Details for Alice Lead");
    expect(toggle).toHaveTextContent(/^Details$/);
    expect(toggle).toHaveFocus();
  });

  it("uses stacked, clipped-safe rows and marks stale open work without dimming it", () => {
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
    expect(row).toHaveClass("min-w-0", "overflow-hidden");
    expect(row).toHaveClass("border-[var(--color-warning)]");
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
    expect(within(reopen).getByText("Deadline passed")).toBeVisible();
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
    expect(badge).toHaveTextContent("My group: 1 reporter · whole organization: 3 reporters");
    expect(badge).not.toHaveAttribute("title");
    const nowrapTexts = Array.from(badge.querySelectorAll(".whitespace-nowrap")).map(
      (element) => element.textContent,
    );
    expect(nowrapTexts).toEqual(["1 reporter", "3 reporters"]);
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
    expect(badge).toHaveTextContent("My group: 1 reporter");
    expect(badge).not.toHaveTextContent(/whole organization/);
    expect(badge).not.toHaveAttribute("title");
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
    expect(showAll).toHaveAttribute("data-size", "touch");
    expect(showAll).toHaveClass("min-h-(--touch-target-min)");
    const badge = screen.getByRole("heading", { name: "Review queue" }).nextElementSibling;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected count badge");
    expect(badge).toHaveTextContent("My group: 2 reporters");
    fireEvent.click(showAll);
    expect(screen.getByRole("heading", { name: "Review queue" })).toHaveFocus();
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
    const note = within(row).getByText("Products with a status without a risk: 2");
    expect(note).toBeVisible();
    expect(note).toHaveAttribute("data-attention", "marked-products");
    expect(note.closest('[data-slot="badge"]')).toBeNull();
    expect(within(row).getByText("5 records").parentElement).toContainElement(note);

    rerender(
      <LeadSummaryTable
        leads={[makeLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
      />,
    );
    expect(
      within(leadRow("Alice Lead")).queryByText("Products with a status without a risk: 2"),
    ).not.toBeInTheDocument();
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

    rerender(<LeadSummaryTable leads={[submitted]} queueLoaded={false} {...props} />);
    expect(screen.getByText("No reporters in the current period.")).toBeVisible();

    rerender(<LeadSummaryTable leads={[]} queueLoaded {...props} />);
    expect(screen.getByText("No reporters in the current period.")).toBeVisible();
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
    expect(badge).toHaveTextContent("whole organization: 3 reporters");
    expect(badge).not.toHaveTextContent("My group");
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

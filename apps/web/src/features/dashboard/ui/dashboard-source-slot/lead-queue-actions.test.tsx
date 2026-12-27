import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { readPackageStyleSource } from "../../../../test-utils/package-style-source";
import type { LeadInfo } from "../../model/dashboard";
import { LeadPrimaryAction, LeadSecondaryActions } from "./lead-queue-actions";

const THEME_CSS = readPackageStyleSource();

vi.mock("./remind-lead-button", () => ({
  RemindLeadButton: () => <button type="button">Remind</button>,
}));
vi.mock("../reopen-requests-card/request-changes-button", () => ({
  RequestChangesButton: () => <button type="button">Request changes</button>,
}));
vi.mock("../reopen-requests-card/revoke-lead-button", () => ({
  RevokeLeadButton: () => <button type="button">Revoke</button>,
}));

const REPORT_ID = "10000000-0000-4000-8000-000000000001";

function lead(actions: LeadInfo["actions"]): LeadInfo {
  return {
    id: "20000000-0000-4000-8000-000000000001",
    initials: "AL",
    name: "Alice Lead",
    role: "lead",
    status: "draft",
    trafficLights: [],
    signal: "no-signal",
    requestsReopen: false,
    deadlinePassed: false,
    missedDays: null,
    lateDays: null,
    lastEditAt: new Date(),
    submittedAt: null,
    isStale: false,
    isCurrentUser: false,
    reportContentCount: 1,
    reportSectionId: "30000000-0000-4000-8000-000000000001",
    version: 2,
    reviews: [],
    reminderRuleId: "40000000-0000-4000-8000-000000000001",
    reviewState: "none",
    reviewLabel: "Not reviewed",
    attentionLabel: "No status",
    markedProducts: [],
    actions,
    priority: "active",
  };
}

function renderActions(value: LeadInfo) {
  const onMutated = vi.fn();
  return render(
    <>
      <LeadPrimaryAction lead={value} reportId={REPORT_ID} onMutated={onMutated} />
      <LeadSecondaryActions lead={value} reportId={REPORT_ID} onMutated={onMutated} />
    </>,
  );
}

function expectUncancelledModifiedClick(link: HTMLElement, modifier: string) {
  let cancelledByLink = true;
  document.addEventListener(
    "click",
    (event) => {
      cancelledByLink = event.defaultPrevented;
      event.preventDefault();
    },
    { once: true },
  );
  fireEvent.click(link, { [modifier]: true, button: 0 });
  expect(cancelledByLink).toBe(false);
}

describe("lead queue contextual actions", () => {
  it("keeps the native Review link first in keyboard order", async () => {
    renderActions(
      lead({
        canOpen: true,
        canReview: true,
        canRemind: false,
        canRequestChanges: false,
        canRevoke: false,
      }),
    );
    await userEvent.tab();
    expect(
      screen.getByRole("link", {
        name: "Review Alice Lead report section",
      }),
    ).toHaveFocus();
    await userEvent.tab();
    expect(
      screen.getByRole("link", {
        name: "Open Alice Lead report section",
      }),
    ).toHaveFocus();
  });
  it("makes Open primary and Remind secondary for a content-bearing draft", () => {
    renderActions(
      lead({
        canOpen: true,
        canRemind: true,
        canReview: false,
        canRequestChanges: false,
        canRevoke: false,
      }),
    );

    expect(screen.getByRole("link", { name: "Open Alice Lead report section" })).toHaveAttribute(
      "href",
      `/head/report/${REPORT_ID}?authorId=20000000-0000-4000-8000-000000000001`,
    );
    expect(screen.getByRole("button", { name: "Remind" })).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Review Alice Lead report section" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request changes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revoke" })).not.toBeInTheDocument();
  });

  it.each([
    { deadlinePassed: false, canRemind: true, reminderRuleId: "rule" },
    { deadlinePassed: true, canRemind: false, reminderRuleId: "rule" },
    { deadlinePassed: true, canRemind: true, reminderRuleId: null },
    { deadlinePassed: true, canRemind: true, reminderRuleId: "" },
  ])(
    "keeps Open as the primary action without an eligible reminder (%o)",
    ({ deadlinePassed, canRemind, reminderRuleId }) => {
      const value = {
        ...lead({
          canOpen: true,
          canRemind,
          canReview: false,
          canRequestChanges: false,
          canRevoke: false,
        }),
        deadlinePassed,
        reminderRuleId,
      };
      render(<LeadPrimaryAction lead={value} reportId={REPORT_ID} onMutated={vi.fn()} />);
      expect(
        screen.getByRole("link", { name: "Open Alice Lead report section" }),
      ).toHaveTextContent("Open");
      expect(screen.queryByRole("button", { name: "Remind" })).toBeNull();
    },
  );

  it("puts exactly one eligible overdue reminder in the summary, with Open in details", () => {
    const value = {
      ...lead({
        canOpen: true,
        canRemind: true,
        canReview: false,
        canRequestChanges: false,
        canRevoke: false,
      }),
      deadlinePassed: true,
    };
    const onMutated = vi.fn();
    const { rerender } = render(
      <LeadPrimaryAction lead={value} reportId={REPORT_ID} onMutated={onMutated} />,
    );
    expect(screen.getByRole("button", { name: "Remind" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Open Alice Lead report section" })).toBeNull();
    rerender(
      <>
        <LeadPrimaryAction lead={value} reportId={REPORT_ID} onMutated={onMutated} />
        <LeadSecondaryActions lead={value} reportId={REPORT_ID} onMutated={onMutated} />
      </>,
    );
    expect(screen.getAllByRole("button", { name: "Remind" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Open Alice Lead report section" })).toBeVisible();
  });

  it("makes Review primary and keeps Open, Request changes, and Revoke distinct", () => {
    renderActions({
      ...lead({
        canOpen: true,
        canRemind: false,
        canReview: true,
        canRequestChanges: true,
        canRevoke: true,
      }),
      status: "submitted",
      submittedAt: new Date("2026-09-15T08:00:00Z"),
    });

    const reviewLink = screen.getByRole("link", {
      name: "Review Alice Lead report section",
    });
    expect(reviewLink).toHaveAttribute(
      "href",
      `/head/report/${REPORT_ID}?authorId=20000000-0000-4000-8000-000000000001&scope=lead&review=1`,
    );
    expect(reviewLink).toHaveClass(
      "min-h-[var(--touch-target-min)]",
      "text-[var(--color-brand-accent)]",
    );
    expectUncancelledModifiedClick(reviewLink, "ctrlKey");
    expectUncancelledModifiedClick(reviewLink, "metaKey");
    expect(reviewLink).not.toHaveAttribute("role", "button");
    expect(screen.getByRole("link", { name: "Review Alice Lead report section" })).toBeVisible();
    const openLink = screen.getByRole("link", {
      name: "Open Alice Lead report section",
    });
    expect(openLink).toBeVisible();
    expect(openLink).toHaveClass("bg-[var(--color-card)]");
    expect(screen.getByRole("button", { name: "Request changes" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Revoke" })).toBeVisible();

    const actionGroup = screen.getByLabelText("Reporter actions");
    expect(actionGroup).toHaveClass(
      "[&>a]:h-[var(--dashboard-action-h)]",
      "[&>a]:w-[var(--dashboard-detail-action-w)]",
      "[&>button]:h-[var(--dashboard-action-h)]",
      "[&>button]:w-[var(--dashboard-detail-action-w)]",
      "max-sm:[&>a]:w-full",
      "max-sm:[&>button]:w-full",
    );
    expect(THEME_CSS).toMatch(/--dashboard-detail-action-w:\s*14rem/);
  });

  it("leaves the focus frame of the queue links to the shared outline rule", () => {
    renderActions(
      lead({
        canOpen: true,
        canReview: true,
        canRemind: false,
        canRequestChanges: false,
        canRevoke: false,
      }),
    );

    // A ring of its own in the fill colour with no gap is invisible on the
    // filled Review link; any focus class here would replace the shared rule.
    for (const link of screen.getAllByRole("link")) {
      expect(link.className).not.toMatch(/focus|outline|ring/u);
    }
  });

  it("keeps a published content row navigation-only", () => {
    renderActions(
      lead({
        canOpen: true,
        canRemind: false,
        canReview: false,
        canRequestChanges: false,
        canRevoke: false,
      }),
    );

    expect(screen.getByRole("link", { name: "Open Alice Lead report section" })).toBeVisible();
    expect(screen.getByText("No additional actions for this state.")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders read-only text for a row with no available primary action", () => {
    renderActions(
      lead({
        canOpen: false,
        canRemind: false,
        canReview: false,
        canRequestChanges: false,
        canRevoke: false,
      }),
    );

    expect(screen.getByText("Read only")).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

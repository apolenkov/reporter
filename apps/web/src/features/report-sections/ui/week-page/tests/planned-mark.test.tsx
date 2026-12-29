// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../../shared/hooks/viewport/show-on-phone.test-support";
import { StatusOverviewItemPreview } from "../../status-overview-item-metadata/status-overview-item-preview";
import { overviewItem } from "../../status-overview-status-input/status-overview.fixtures";
import { OverviewLayoutContext } from "../overview-layout-context";

it("shows one named icon without a status caption per unanswered week record", () => {
  const items = [1, 2].map((index) => ({
    ...overviewItem(index),
    source: "previous" as const,
    editTarget: null,
    continuity: null,
    verdict: "pending" as const,
  }));
  render(
    <OverviewLayoutContext.Provider value="week-page">
      {items.map((item) => (
        <StatusOverviewItemPreview key={item.key} item={item} />
      ))}
    </OverviewLayoutContext.Provider>,
  );

  for (const item of items) {
    const row = screen.getByRole("group", { name: `Planned last week: ${item.text}` });
    expect(within(row).getByRole("img")).toHaveAccessibleName("Not answered");
    expect(row).not.toHaveTextContent("Not answered");
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("puts a read-only unanswered plan on the same phone status line as completed work", () => {
  showOnPhone();
  const done = { ...overviewItem(1), workflowStatus: "done" as const, editTarget: null };
  const pending = {
    ...overviewItem(2),
    source: "previous" as const,
    editTarget: null,
    continuity: null,
    verdict: "pending" as const,
  };
  const { container } = render(
    <OverviewLayoutContext.Provider value="week-page">
      <StatusOverviewItemPreview item={done} />
      <StatusOverviewItemPreview item={pending} />
    </OverviewLayoutContext.Provider>,
  );

  const statuses = container.querySelectorAll("[data-record-status]");
  expect(statuses).toHaveLength(2);
  expect(statuses[0]).toHaveTextContent("Done");
  expect(statuses[1]).toHaveTextContent("Not answered");
  const row = screen.getByRole("group", { name: `Planned last week: ${pending.text}` });
  expect(within(row).queryByRole("button")).not.toBeInTheDocument();
});

const previousPlan = {
  ...overviewItem(3),
  source: "previous" as const,
  editTarget: null,
  continuity: null,
};

it("keeps answers available on a phone when the lead can decide a pending plan", async () => {
  showOnPhone();
  const user = userEvent.setup();
  const onVerdict = vi.fn().mockResolvedValue(null);
  const item = { ...previousPlan, verdict: "pending" as const, workflowStatus: "planned" as const };
  render(
    <OverviewLayoutContext.Provider value="week-page">
      <StatusOverviewItemPreview item={item} onVerdict={onVerdict} />
    </OverviewLayoutContext.Provider>,
  );

  const row = screen.getByRole("group", { name: `Planned last week: ${item.text}` });
  expect(row).not.toHaveTextContent("Not answered");
  expect(onVerdict).not.toHaveBeenCalled();
  await user.click(within(row).getByRole("button", { name: /What about it/ }));
  const done = await screen.findByRole("menuitem", { name: "Done" });
  expect(onVerdict).not.toHaveBeenCalled();
  await user.click(done);
  expect(onVerdict).toHaveBeenCalledExactlyOnceWith(item, "done", undefined);
});

it("keeps the recorded answer instead of an unanswered caption on a phone", () => {
  showOnPhone();
  const item = { ...previousPlan, verdict: "done" as const, workflowStatus: "done" as const };
  render(
    <OverviewLayoutContext.Provider value="week-page">
      <StatusOverviewItemPreview item={item} />
    </OverviewLayoutContext.Provider>,
  );

  expect(screen.getByRole("img", { name: "Done" })).toBeVisible();
  expect(screen.queryByText("Not answered")).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

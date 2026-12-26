import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { OverviewVisibleWeek } from "../overview-record-context/overview-record-context";
import { StatusOverviewItemPreview } from "./status-overview-item-preview";

const item: StatusOverviewItem = {
  key: "item-1",
  recordId: "item-1",
  source: "current",
  editTarget: { recordId: "item-1", source: "current" },
  stableId: "stable-1",
  text: "Original text",
  tag: "feature",
  stageNames: ["Development"],
  pausedReason: null,
  resolution: null,
  outcomeHistory: [],
  comments: [],
  canResolve: false,
  canRestore: false,
  workflowStatus: "in_progress",
  continuity: "continued",
};

describe("StatusOverviewItemPreview in a week the reader left", () => {
  it("closes the record's panel with its week", async () => {
    const inWeek = (week: string) => (
      <OverviewVisibleWeek value={week}>
        <StatusOverviewItemPreview item={item} />
      </OverviewVisibleWeek>
    );
    const view = render(inWeek("current"));
    await userEvent.click(screen.getByRole("button", { name: /Original text/u }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    view.rerender(inWeek("next"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("StatusOverviewItemPreview reveal and keyboard", () => {
  const handlers = {
    onEditItem: vi.fn(),
    onMoveItem: vi.fn(),
    onResolvePlan: vi.fn(),
    onSetStatus: vi.fn(),
    onSetStages: vi.fn(),
    ownedStages: ["Development", "Testing"],
  };

  it("reserves a decorative pencil and keeps hover free of extra controls", async () => {
    render(<StatusOverviewItemPreview item={item} {...handlers} />);
    const title = screen.getByRole("button", {
      name: "Original text: Edit text, This week",
    });
    expect(title.querySelector(".overview-pencil")).toHaveAttribute("aria-hidden", "true");
    const details = screen.getByRole("button", {
      name: "Edit details: Original text",
    });
    const controls = screen.getAllByRole("button");
    expect(controls).toContain(details);
    await userEvent.hover(title);
    expect(screen.getAllByRole("button")).toEqual(controls);
    expect(screen.queryByRole("button", { name: /Move|Discussion/i })).toBeNull();
  });
  it("tabs from status to the record without adding stops for its stages", async () => {
    render(<StatusOverviewItemPreview item={item} {...handlers} />);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Mark done: Original text" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "All statuses: Original text" })).toHaveFocus();
    await userEvent.tab();
    const title = screen.getByRole("button", { name: /Edit text,/ });
    expect(title).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(handlers.onEditItem).toHaveBeenCalledWith(item.editTarget);
  });
  it("opens the same record when its stage is tapped", async () => {
    render(<StatusOverviewItemPreview item={item} {...handlers} />);
    await userEvent.click(screen.getByRole("img", { name: "Stage: Development" }));
    expect(handlers.onEditItem).toHaveBeenCalledWith(item.editTarget);
  });
  it("draws last week's stage icons at full colour, as measured", () => {
    render(<StatusOverviewItemPreview item={{ ...item, source: "previous" }} />);

    const icon = screen.getByRole("img", { name: "Stage: Development" });
    expect(icon.closest('[class*="opacity-"]')).toBeNull();
  });

  it("withholds the pencil from frozen results", () => {
    render(<StatusOverviewItemPreview item={{ ...item, source: "previous", editTarget: null }} />);
    expect(document.querySelector(".overview-pencil")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewItem } from "../../../model/status-overview-next-step/status-overview";
import { OverviewRecordContext } from "../../overview-record-context/overview-record-context";
import { OverviewLayoutContext } from "../../week-page/overview-layout-context";
import { StatusOverviewItemPreview } from "../status-overview-item-preview";
import { DeleteRecord } from "../week-record-actions";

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

const MENU_TRIGGER = "All statuses: Original text";

describe("StatusOverviewItemPreview status menu", () => {
  it("opens every status from a single icon without writing", async () => {
    const user = userEvent.setup();
    const onSetStatus = vi.fn();
    const onEditItem = vi.fn();
    render(
      <StatusOverviewItemPreview item={item} onEditItem={onEditItem} onSetStatus={onSetStatus} />,
    );

    const trigger = screen.getByRole("button", { name: MENU_TRIGGER });
    expect(trigger).toHaveAttribute("data-overview-focus", "edit:current:stable-1");
    expect(trigger).toHaveAccessibleDescription("In progress");
    await user.click(trigger);
    expect(onSetStatus).not.toHaveBeenCalled();
    const labels = screen.getAllByRole("menuitem").map((entry) => entry.textContent);
    expect(labels).toEqual([
      "Done",
      "In progress",
      "Not started",
      "Paused…",
      "Postponed",
      "Move to next week",
      "Won’t do…",
    ]);
    expect(screen.getByRole("menuitem", { name: "In progress" })).toHaveAttribute(
      "aria-current",
      "true",
    );

    await user.click(screen.getByRole("menuitem", { name: "Done" }));
    expect(onSetStatus).toHaveBeenCalledWith(expect.objectContaining({ key: "item-1" }), "done", {
      focusKey: "edit:current:stable-1",
    });
    expect(onEditItem).not.toHaveBeenCalled();
  });

  it("opens a Next record without a status menu", async () => {
    const user = userEvent.setup();
    render(
      <StatusOverviewItemPreview
        item={{ ...item, source: "next", workflowStatus: "planned" }}
        onSetStatus={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /View text,/ }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("button", { name: /Choose outcome/ })).toBeNull();
  });

  it("opens from the keyboard and returns focus to the menu control", async () => {
    const user = userEvent.setup();
    render(<StatusOverviewItemPreview item={item} onSetStatus={vi.fn()} />);

    const trigger = screen.getByRole("button", { name: MENU_TRIGGER });
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("marks an unconfirmed carried item on the icon and anchors the readiness link", async () => {
    const user = userEvent.setup();
    const onConfirmItem = vi.fn();
    const onSetStatus = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={{
          ...item,
          needsConfirmation: true,
          workflowStatus: "planned",
        }}
        onConfirmItem={onConfirmItem}
        onSetStatus={onSetStatus}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Carried status unconfirmed",
    });
    expect(trigger).toHaveAttribute("id", "confirm:current:stable-1");
    expect(trigger).toHaveAttribute("data-overview-focus", "confirm:current:stable-1");
    expect(trigger.querySelector(".lucide-circle-question-mark")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Confirm/ })).toBeNull();

    // Keeping the shown status is the confirmation; no separate button.
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Not started" }));
    expect(onConfirmItem).toHaveBeenCalledTimes(1);
    expect(onSetStatus).not.toHaveBeenCalled();

    // Any other status goes through the status write, which clears the marker.
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "In progress" }));
    expect(onSetStatus).toHaveBeenCalledWith(
      expect.objectContaining({ key: "item-1" }),
      "in_progress",
      { focusKey: "confirm:current:stable-1" },
    );
  });

  it("labels a carried in-progress item as continued but not updated", () => {
    render(
      <StatusOverviewItemPreview
        item={{ ...item, needsConfirmation: true }}
        onSetStatus={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Carried status unconfirmed",
      }),
    ).toBeInTheDocument();
  });

  it("gives every status its own shape, not only a colour", () => {
    const shapes = (["planned", "in_progress", "paused", "postponed", "done"] as const).map(
      (workflowStatus) => {
        const { container, unmount } = render(
          <StatusOverviewItemPreview item={{ ...item, workflowStatus, source: "current" }} />,
        );
        const markup = container.querySelector("svg")?.innerHTML ?? "";
        unmount();
        return markup;
      },
    );
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it("keeps the linked Next projection a plain image; its text still edits", async () => {
    const user = userEvent.setup();
    const onEditItem = vi.fn();
    const onEditItemText = vi.fn();
    const projection = {
      ...item,
      source: "next" as const,
      workflowStatus: "planned" as const,
      editTarget: {
        recordId: "item-1",
        source: "current" as const,
        focusNextStep: true,
      },
    };
    render(
      <StatusOverviewItemPreview
        item={projection}
        onEditItem={onEditItem}
        onEditItemText={onEditItemText}
        onSetStatus={vi.fn()}
      />,
    );

    expect(screen.queryByRole("img", { name: /Choose outcome/ })).toBeNull();
    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, Next week",
      }),
    );
    expect(onEditItem).toHaveBeenCalledWith(projection.editTarget);
    expect(onEditItemText).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: "Edit item text" })).toBeNull();
  });
});

it.each(["planned", "in_progress", "paused", "postponed", "done"] as const)(
  "uses the icon as the sole status trigger for %s",
  async (workflowStatus) => {
    const user = userEvent.setup();
    render(
      <OverviewLayoutContext.Provider value="week-page">
        <StatusOverviewItemPreview item={{ ...item, workflowStatus }} onSetStatus={vi.fn()} />
      </OverviewLayoutContext.Provider>,
    );
    const menu = screen.getByRole("button", { name: MENU_TRIGGER });
    expect(menu.closest(".overview-status-buttons")?.querySelectorAll("button")).toHaveLength(1);
    expect(menu).toHaveAttribute("data-overview-status-action");
    await user.click(menu);
    expect(
      screen
        .getAllByRole("menuitem")
        .filter((choice) => choice.getAttribute("aria-current") === "true"),
    ).toHaveLength(1);
  },
);

it("keeps a separator before the terminal choice when the toolbar owns Move", async () => {
  render(
    <OverviewLayoutContext value="week-page">
      <StatusOverviewItemPreview item={item} onSetStatus={vi.fn()} onMoveItem={vi.fn()} />
    </OverviewLayoutContext>,
  );
  expect(screen.getByRole("button", { name: "Move to next week" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: MENU_TRIGGER }));
  expect(screen.queryByRole("menuitem", { name: "Move to next week" })).toBeNull();
  const terminal = screen.getByRole("menuitem", { name: "Won’t do…" });
  expect(terminal.previousElementSibling).toBe(screen.getByRole("separator"));
});

it("explains a blocked weekly move without offering a duplicate action", async () => {
  const move = vi.fn();
  render(
    <OverviewLayoutContext value="week-page">
      <StatusOverviewItemPreview
        item={{ ...item, workflowStatus: "done" }}
        onSetStatus={vi.fn()}
        onMoveItem={move}
      />
    </OverviewLayoutContext>,
  );
  expect(screen.queryByRole("button", { name: "Move to next week" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: MENU_TRIGGER }));
  const option = screen.getByRole("menuitem", { name: "Move to next week" });
  expect(option).toHaveAttribute("aria-disabled", "true");
  expect(option).toHaveAccessibleDescription("Done items stay in This week");
  await userEvent.click(option);
  expect(move).not.toHaveBeenCalled();
});

it("requires a fresh deletion request after permissions return", async () => {
  const remove = vi.fn();
  const row = (allowed: boolean) => (
    <OverviewRecordContext
      value={{ active: null, submitted: false, removeItem: () => (allowed ? remove : undefined) }}
    >
      <DeleteRecord item={item} />
    </OverviewRecordContext>
  );
  const view = render(row(true));
  await userEvent.click(screen.getByRole("button", { name: "Delete this item?" }));
  expect(await screen.findByRole("alertdialog")).toBeVisible();
  view.rerender(row(false));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  view.rerender(row(true));
  expect(screen.getByRole("button", { name: "Delete this item?" })).toBeVisible();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(remove).not.toHaveBeenCalled();
});

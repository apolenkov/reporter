import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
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

describe("StatusOverviewItemPreview inline edit", () => {
  it("shows what changed since last week in words and nothing without changes", () => {
    const { rerender } = render(
      <StatusOverviewItemPreview
        item={{
          ...item,
          weekChanges: [
            { kind: "status", from: "in_progress", to: "done" },
            { kind: "risk-appeared" },
            { kind: "text" },
          ],
        }}
      />,
    );
    expect(
      screen.getByText("Since last week: status — was “In progress”; risk appeared; text changed"),
    ).toBeVisible();
    rerender(<StatusOverviewItemPreview item={item} />);
    expect(screen.queryByText(/Since last week/)).toBeNull();
  });

  it("commits text before opening details when its pencil is clicked", async () => {
    const user = userEvent.setup();
    const onEditItemText = vi.fn();
    const onEditItem = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={item}
        onEditItem={onEditItem}
        onEditItemText={onEditItemText}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    );
    const field = screen.getByRole("textbox", { name: "Edit item text" });
    await user.clear(field);
    await user.type(field, "Saved before details");
    const details = screen.getByRole("button", {
      name: "Edit details: Original text",
    });
    await user.click(details);

    expect(onEditItemText).toHaveBeenCalledExactlyOnceWith(item, "Saved before details");
    expect(onEditItem).toHaveBeenCalledExactlyOnceWith(item.editTarget);
    expect(details).toHaveFocus();
    expect(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    ).not.toHaveFocus();
  });

  it("puts the caret after the text, so typing continues it", async () => {
    const user = userEvent.setup();
    render(<StatusOverviewItemPreview item={item} onEditItemText={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Original text: Edit text, This week" }));
    await user.keyboard(" and more");
    expect(screen.getByRole("textbox", { name: "Edit item text" })).toHaveValue(
      "Original text and more",
    );
  });

  it("grows the inline editor to fit a long description", async () => {
    const user = userEvent.setup();
    const scrollHeight = vi
      .spyOn(HTMLElement.prototype, "scrollHeight", "get")
      .mockReturnValue(120);
    try {
      render(<StatusOverviewItemPreview item={item} onEditItemText={vi.fn()} />);
      await user.click(
        screen.getByRole("button", {
          name: "Original text: Edit text, This week",
        }),
      );
      const field = screen.getByRole("textbox", { name: "Edit item text" });
      expect(field.style.height).toBe("120px");
      scrollHeight.mockReturnValue(180);
      await user.type(field, " and more");
      expect(field.style.height).toBe("180px");
    } finally {
      scrollHeight.mockRestore();
    }
  });

  it("refits the inline editor when the window width changes", async () => {
    const user = userEvent.setup();
    const scrollHeight = vi
      .spyOn(HTMLElement.prototype, "scrollHeight", "get")
      .mockReturnValue(120);
    try {
      render(<StatusOverviewItemPreview item={item} onEditItemText={vi.fn()} />);
      await user.click(
        screen.getByRole("button", {
          name: "Original text: Edit text, This week",
        }),
      );
      const field = screen.getByRole("textbox", { name: "Edit item text" });
      scrollHeight.mockReturnValue(200);
      window.dispatchEvent(new Event("resize"));
      expect(field.style.height).toBe("200px");
    } finally {
      scrollHeight.mockRestore();
    }
  });

  it("keeps the editor open until a press on a control below it is released", async () => {
    const user = userEvent.setup();
    const onEditItemText = vi.fn();
    const onEditItem = vi.fn();
    render(
      <StatusOverviewItemPreview
        item={item}
        onEditItem={onEditItem}
        onEditItemText={onEditItemText}
      />,
    );
    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    );
    const field = screen.getByRole("textbox", { name: "Edit item text" });
    await user.type(field, " changed");
    const details = screen.getByRole("button", {
      name: "Edit details: Original text",
    });
    await user.pointer({ keys: "[MouseLeft>]", target: details });

    expect(onEditItemText).toHaveBeenCalledExactlyOnceWith(item, "Original text changed");
    expect(screen.getByRole("textbox", { name: "Edit item text" })).toBeInTheDocument();

    await user.pointer({ keys: "[/MouseLeft]", target: details });
    expect(onEditItem).toHaveBeenCalledExactlyOnceWith(item.editTarget);
    await waitFor(() => {
      expect(screen.queryByRole("textbox", { name: "Edit item text" })).toBeNull();
    });
  });

  it("closes a pressed editor at once when the window loses focus", async () => {
    const user = userEvent.setup();
    render(<StatusOverviewItemPreview item={item} onEditItem={vi.fn()} onEditItemText={vi.fn()} />);
    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    );
    await user.pointer({
      keys: "[MouseLeft>]",
      target: screen.getByRole("button", {
        name: "Edit details: Original text",
      }),
    });
    expect(screen.getByRole("textbox", { name: "Edit item text" })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(screen.queryByRole("textbox", { name: "Edit item text" })).toBeNull();
  });

  it("drops an inline editor on readonly transition without saving or reopening", async () => {
    const user = userEvent.setup();
    const onEditItemText = vi.fn();
    const { rerender } = render(
      <StatusOverviewItemPreview item={item} onEditItemText={onEditItemText} />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    );
    const field = screen.getByRole("textbox", { name: "Edit item text" });
    await user.clear(field);
    await user.type(field, "Unconfirmed private draft");
    const readonlyItem = {
      ...item,
      source: "previous" as const,
      editTarget: null,
    };
    rerender(<StatusOverviewItemPreview item={readonlyItem} onEditItemText={onEditItemText} />);

    expect(screen.queryByRole("textbox", { name: "Edit item text" })).toBeNull();
    expect(onEditItemText).not.toHaveBeenCalled();

    rerender(<StatusOverviewItemPreview item={item} onEditItemText={onEditItemText} />);
    expect(screen.queryByRole("textbox", { name: "Edit item text" })).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Original text: Edit text, This week",
      }),
    ).toBeVisible();
  });
});

import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  focusCard,
  item,
} from "../status-overview-inline-item-editor/status-overview-item-icons.test-support";
import { StatusOverviewItemPreview } from "./status-overview-item-preview";

function line(): HTMLElement {
  const element = document.querySelector<HTMLElement>("[data-overview-item-preview]");
  if (!element) throw new Error("Expected the item preview");
  return element;
}

describe("RecordLine keys and press", () => {
  it("puts a full-width title before clarification in the keyboard order", () => {
    const style = document.createElement("style");
    style.textContent = ".overview-record-trigger { flex-basis: 100% }";
    document.head.append(style);
    try {
      render(
        <StatusOverviewItemPreview
          item={{ ...item, needsConfirmation: true }}
          onClarify={vi.fn()}
        />,
      );
      expect(line()).toHaveClass("overview-record");
      expect(line()).toHaveAttribute("tabindex", "-1");
      const controls = [...line().querySelectorAll<HTMLElement>("[data-overview-focus]")];
      expect(controls.map((control) => control.dataset.overviewFocus)).toEqual([
        "title:current:stable-1",
        "clarify:current:stable-1",
      ]);
    } finally {
      style.remove();
    }
  });

  it("moves the focused line to the other week with Alt+ArrowRight", () => {
    const onMoveItem = vi.fn();
    render(<StatusOverviewItemPreview item={item} onMoveItem={onMoveItem} />);
    focusCard();
    const event = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    line().dispatchEvent(event);
    expect(onMoveItem).toHaveBeenCalledWith(item, "next", "move:current:stable-1");
    // The line owns the shortcut, so the browser never sees the key.
    expect(event.defaultPrevented).toBe(true);
  });

  it("hears the same Alt+arrow from a control inside the line", () => {
    const onMoveItem = vi.fn();
    render(<StatusOverviewItemPreview item={item} onMoveItem={onMoveItem} />);
    const trigger = line().querySelector<HTMLElement>(".overview-record-trigger");
    if (!trigger) throw new Error("Expected the record trigger");
    fireEvent.keyDown(trigger, { key: "ArrowRight", altKey: true });
    expect(onMoveItem).toHaveBeenCalledOnce();
  });

  it("opens the record when a press on the line's own empty space is released", () => {
    const onEditItem = vi.fn();
    render(<StatusOverviewItemPreview item={item} onEditItem={onEditItem} />);
    fireEvent.pointerUp(line());
    expect(onEditItem).toHaveBeenCalledWith(item.editTarget);
  });

  it("does not act on a release or a shortcut pressed outside the line", () => {
    const onEditItem = vi.fn();
    const onMoveItem = vi.fn();
    render(
      <StatusOverviewItemPreview item={item} onEditItem={onEditItem} onMoveItem={onMoveItem} />,
    );
    const outside = document.createElement("p");
    document.body.append(outside);
    fireEvent.pointerUp(outside);
    fireEvent.keyDown(outside, { key: "ArrowRight", altKey: true });
    expect(onEditItem).not.toHaveBeenCalled();
    expect(onMoveItem).not.toHaveBeenCalled();
  });
});

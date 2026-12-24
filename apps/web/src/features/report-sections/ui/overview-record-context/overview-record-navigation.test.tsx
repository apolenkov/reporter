import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Popover, PopoverAnchor } from "@weeklyreport/ui/components/ui/popover";
import { toast } from "sonner";
import { afterEach, expect, it, vi } from "vitest";

import { setupPanel } from "../overview-record-panel/overview-record-panel.test-support";
import { OverviewRecordSurface } from "../overview-record-panel/overview-record-surface";
import { item } from "../status-overview-inline-item-editor/status-overview-item-icons.test-support";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";
import { OverviewRecordContext } from "./overview-record-context";

afterEach(() => vi.restoreAllMocks());
it.each([true, false])(
  "tabbing to details keeps a changed panel and closes a clean panel (changed %s)",
  async (changed) => {
    const { close, save } = setupPanel();
    render(<button>Following record</button>);
    const rects = document.body.getClientRects();
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue(
      Object.assign(Object.create(rects), { length: 1 }) as DOMRectList,
    );
    if (changed)
      await userEvent.type(screen.getByRole("textbox", { name: "Item text" }), " updated");
    const last = screen.getByRole("button", { name: "Save" });
    last.focus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Edit details: Original text" })).toHaveFocus();
    expect(close).toHaveBeenCalledTimes(changed ? 0 : 1);
    expect(save).not.toHaveBeenCalled();
  },
);
it("returns to the text button from the first field and leaves clean outside clicks unsaved", async () => {
  const { close, save } = setupPanel();
  const first = screen.getByRole("textbox", { name: "Item text" });
  first.focus();
  await userEvent.tab({ shift: true });
  expect(screen.getByRole("button", { name: /Edit text,/ })).toHaveFocus();
  expect(close).toHaveBeenCalled();
  close.mockClear();
  await userEvent.click(document.body);
  expect(close).toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});
it("keeps Enter during composition in the field", () => {
  const { save } = setupPanel();
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Item text" }), {
    key: "Enter",
    isComposing: true,
  });
  expect(save).not.toHaveBeenCalled();
});

it("says why Alt+arrow does not move a record that is open for reading", async () => {
  const info = vi.spyOn(toast, "info");
  render(
    <OverviewRecordContext.Provider value={{ active: null, submitted: false }}>
      <StatusOverviewItemPreview item={item} />
    </OverviewRecordContext.Provider>,
  );
  await userEvent.click(screen.getByRole("button", { name: new RegExp(item.text, "u") }));
  act(() => {
    screen.getByRole("button", { name: "Move to next week" }).focus();
  });
  await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
  expect(info).toHaveBeenCalledExactlyOnceWith("You do not have permission to edit this item.");
});

it("closes a clean panel on a press outside, but not on a message above the page", async () => {
  const close = vi.fn();
  const onContinue = vi.fn();
  render(
    <>
      <div role="status" data-notice="">
        <button type="button" onClick={onContinue}>
          Continue
        </button>
      </div>
      <p>Page</p>
      <Popover open>
        <PopoverAnchor />
        <OverviewRecordSurface
          trigger={{ current: null }}
          dirty={false}
          nested={false}
          close={close}
          cancel={vi.fn()}
        >
          <button type="button">Save</button>
        </OverviewRecordSurface>
      </Popover>
    </>,
  );
  // The popover listens for outside presses only from the next task on.
  await new Promise((resolve) => setTimeout(resolve, 0));

  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(onContinue).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();

  await userEvent.click(screen.getByText("Page"));
  await waitFor(() => {
    expect(close).toHaveBeenCalled();
  });
});

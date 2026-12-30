import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { setupPanel as setup } from "./overview-record-panel.test-support";
it("advertises the move shortcut on the move button with a shared tooltip", async () => {
  setup();
  const move = screen.getByRole("button", { name: "Move to next week" });
  expect(move).toHaveAttribute("aria-keyshortcuts", "Alt+ArrowRight");
  await userEvent.hover(move);
  expect(await screen.findByRole("tooltip")).toHaveTextContent("Alt+→");
});

it("moves the open record with Alt+arrow and leaves the keys to the text field", async () => {
  const { move } = setup();
  await userEvent.click(screen.getByRole("textbox", { name: "Item text" }));
  await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
  expect(move).not.toHaveBeenCalled();

  act(() => {
    screen.getByRole("button", { name: "Move to next week" }).focus();
  });
  await userEvent.keyboard("{Alt>}{ArrowLeft}{/Alt}");
  expect(move).not.toHaveBeenCalled();
  await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
  expect(move).toHaveBeenCalledOnce();
});

it("does not move a record with unsaved text", async () => {
  const { move } = setup();
  await userEvent.type(screen.getByRole("textbox", { name: "Item text" }), " revised");
  const arrow = screen.getByRole("button", { name: "Move to next week" });
  expect(arrow).toHaveAttribute("aria-disabled", "true");
  expect(arrow).toHaveClass("aria-disabled:bg-transparent", "aria-disabled:hover:bg-transparent");
  act(() => {
    arrow.focus();
  });
  await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
  expect(move).not.toHaveBeenCalled();
});

it("gives inline phone fields 16px text and a 44px target", () => {
  setup();
  expect(screen.getByRole("textbox", { name: "Item text" })).toHaveClass("text-base");
  expect(screen.getByRole("textbox", { name: "Next step" })).toHaveClass(
    "min-h-[var(--touch-target-min)]",
    "text-base",
    "md:text-sm",
  );
});

it("shows why the occupied next-step field is read-only and links the note to it", () => {
  setup(false, { occupied: true });
  const field = screen.getByRole("textbox", { name: "Next step" });
  const note = screen.getByText("Next week already has this item");
  expect(note).toBeVisible();
  expect(field).toHaveAttribute("aria-describedby", note.id);
  expect(field).not.toHaveAttribute("title");
});

it("retains a changed draft outside and asks before discarding", async () => {
  const { save, close } = setup();
  const field = screen.getByRole("textbox", { name: "Item text" });
  await userEvent.type(field, " revised");
  fireEvent.pointerDown(document.body);
  expect(field).toHaveValue("Original text revised");
  expect(screen.getByText("Not saved")).toBeVisible();
  expect(save).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("alertdialog", { name: "Discard changes?" })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
  expect(field).toHaveFocus();
  expect(close).not.toHaveBeenCalled();
});
it("edits only the step field in the reduced panel and saves on Enter", async () => {
  const { store, save } = setup(true);
  expect(screen.queryByText("Stage")).toBeNull();
  const field = screen.getByRole("textbox", { name: "Step text" });
  await userEvent.clear(field);
  await userEvent.type(field, "Revised plan{Enter}");
  expect(store.getSnapshot().text).toBe("Original text");
  expect(store.getSnapshot().nextStepText).toBe("Revised plan");
  expect(save).toHaveBeenCalledOnce();
});

it("returns focus to Delete after cancelling deletion", async () => {
  setup(true);
  const trigger = screen.getByRole("button", { name: "Delete" });
  await userEvent.click(trigger);
  await userEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Cancel",
    }),
  );
  expect(trigger).toHaveFocus();
});

it("removes the record once after the deletion is confirmed", async () => {
  const { remove } = setup(true);
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  const dialog = screen.getByRole("alertdialog", { name: "Delete this next step?" });
  expect(remove).not.toHaveBeenCalled();
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(remove).toHaveBeenCalledExactlyOnceWith(true);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("keeps the derived step in one window", () => {
  setup(true);
  expect(screen.queryByRole("button", { name: "More details" })).toBeNull();
  expect(screen.getByRole("textbox", { name: "Step text" })).toHaveValue("Draft plan");
  expect(screen.queryByRole("textbox", { name: "Item text" })).toBeNull();
});

it("retains the draft when the pointer or viewport switches to a modal bottom sheet", async () => {
  let narrow = false;
  const media = new EventTarget();
  // A tablet: the sheet of a touch screen, not the window of a phone.
  vi.stubGlobal("matchMedia", (query: string) =>
    query.includes("48rem")
      ? Object.assign(new EventTarget(), { matches: false })
      : Object.assign(media, { matches: narrow }),
  );
  try {
    const { store } = setup();
    const field = screen.getByRole("textbox", { name: "Item text" });
    await userEvent.type(field, " retained");
    narrow = true;
    act(() => {
      media.dispatchEvent(new Event("change"));
    });
    expect(screen.getByRole("dialog", { name: "Item" }).dataset.slot).toBe("sheet-content");
    expect(screen.getByRole("textbox", { name: "Item text" })).toHaveValue(
      "Original text retained",
    );
    narrow = false;
    act(() => {
      media.dispatchEvent(new Event("change"));
    });
    expect(store.getSnapshot().text).toBe("Original text retained");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps an invalid completed plan local instead of dispatching a rejected save", async () => {
  const { store, save } = setup();
  act(() => {
    store.setters.setStatus("completed");
  });
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("A completed item cannot have a next step");
  expect(store.getSnapshot().nextStepText).toBe("Draft plan");
});

it.each([
  ["product-1", 1],
  ["other", 0],
] as const)(
  "requires a matching stage-free project for an empty selection (%s)",
  async (weeklyId, saves) => {
    const { save } = setup(false, { selected: [], owned: [], weeklyId });
    await userEvent.type(screen.getByRole("textbox", { name: "Item text" }), " updated{Enter}");
    expect(save).toHaveBeenCalledTimes(saves);
  },
);

it("lets the author repair an empty selection with the only owned stage", async () => {
  const { save, store } = setup(false, { selected: [], owned: ["Development"] });
  await userEvent.click(screen.getByRole("button", { name: "Development" }));
  expect(store.getSnapshot().stageNames).toEqual(["Development"]);
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledOnce();
});

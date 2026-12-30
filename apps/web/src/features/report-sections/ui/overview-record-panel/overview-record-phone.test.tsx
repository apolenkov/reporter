import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { item } from "../status-overview-inline-item-editor/status-overview-item-icons.test-support";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";
import { OverviewLayoutContext } from "../week-page/overview-layout-context";
import { setupPanel } from "./overview-record-panel.test-support";

afterEach(() => {
  vi.unstubAllGlobals();
});

function viewport(phone: boolean) {
  const media = Object.assign(new EventTarget(), { matches: phone });
  vi.stubGlobal("matchMedia", () => media);
  return (matches: boolean) => {
    media.matches = matches;
    act(() => {
      media.dispatchEvent(new Event("change"));
    });
  };
}

it("focuses the phone heading when reading and returns to the entry on close", async () => {
  viewport(true);
  render(
    <OverviewLayoutContext.Provider value="week-page">
      <StatusOverviewItemPreview item={item} />
    </OverviewLayoutContext.Provider>,
  );
  const trigger = screen.getByText(item.text).closest("button");
  if (!trigger) throw new Error("Missing entry button");
  await userEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Entry" });
  expect(dialog.querySelector("[data-phone-heading]")).toHaveFocus();
  await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  expect(trigger).toHaveFocus();
});

it("keeps the draft across both phone and desktop surfaces", async () => {
  const phone = viewport(false);
  const { store, save } = setupPanel();
  await userEvent.type(screen.getByRole("textbox", { name: "Item text" }), " retained");
  phone(true);
  const dialog = screen.getByRole("dialog", { name: "Entry" });
  const field = within(dialog).getByRole("textbox", { name: "Item text" });
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(field).toHaveValue("Original text retained");
  await userEvent.type(field, " on phone");
  phone(false);
  expect(screen.getByRole("textbox", { name: "Item text" })).toHaveValue(
    "Original text retained on phone",
  );
  expect(store.getSnapshot().text).toBe("Original text retained on phone");
  expect(save).not.toHaveBeenCalled();
});

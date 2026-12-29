import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../../shared/hooks/viewport/show-on-phone.test-support";
import { createItemEditDraftStore } from "../../item-edit-dialog/item-edit-draft-store";
import { OverviewRecordContext } from "../../overview-record-context/overview-record-context";
import { item } from "../../status-overview-inline-item-editor/status-overview-item-icons.test-support";
import { OverviewLayoutContext } from "../../week-page/overview-layout-context";
import { StatusOverviewItemPreview } from "../status-overview-item-preview";

afterEach(() => {
  vi.unstubAllGlobals();
});

function rowActions(open: boolean, textOnly: boolean) {
  if (open) return { controls: {}, inline: {} };
  return { controls: { onEditItem: vi.fn() }, inline: textOnly ? { onEditItemText: vi.fn() } : {} };
}

function rows(open: boolean, textOnly = false, state = "normal") {
  const active = {
    id: "editing",
    source: "current" as const,
    store: createItemEditDraftStore({ item: null, products: [], activities: [], week: "current" }),
    pending: false,
    error: null,
    detailsOpen: true,
    close: vi.fn(),
    save: vi.fn(),
    details: vi.fn(),
  };
  const { controls, inline } = rowActions(open, textOnly);
  return (
    <OverviewLayoutContext value="week-page">
      <OverviewRecordContext
        value={{ active: open ? active : null, submitted: state === "submitted" }}
      >
        <StatusOverviewItemPreview
          item={state === "removed" ? { ...item, editTarget: null } : item}
          {...controls}
        />
        <StatusOverviewItemPreview
          {...inline}
          {...(state === "restored" ? controls : {})}
          item={{ ...item, key: "read", recordId: "read", text: "Read only" }}
        />
        <StatusOverviewItemPreview
          item={{
            ...item,
            key: "restore",
            recordId: "restore",
            editTarget: null,
            canRestore: true,
            text: "Restore",
          }}
          onRestorePlan={open ? undefined : vi.fn()}
        />
      </OverviewRecordContext>
    </OverviewLayoutContext>
  );
}

it.each(["phone", "desktop"])("reserves only previously visible controls on %s", (size) => {
  if (size === "phone") showOnPhone();
  const view = render(rows(false));
  const [editable, readOnly] = view.container.querySelectorAll("[data-overview-item-preview]");
  const slot = "[data-reserved-edit]";
  const action = size === "phone" ? "button[aria-haspopup=menu]" : "[data-overview-detail-action]";
  expect(editable?.querySelector(action)).toBeVisible();
  expect(readOnly?.querySelector(action)).toBeNull();
  expect(editable?.querySelector(slot)).toBeNull();
  expect(readOnly?.querySelector(slot)).toBeNull();
  view.rerender(rows(true));
  expect(editable?.querySelector(slot)).toHaveAttribute("aria-hidden", "true");
  expect(readOnly?.querySelector(slot)).toBeNull();
  view.rerender(rows(false));
  expect(view.container.querySelector(slot)).toBeNull();
  expect(editable?.querySelector(action)).toBeVisible();
});

it.each(["phone", "desktop"])("does not reserve a control for text-only editing on %s", (size) => {
  if (size === "phone") showOnPhone();
  const view = render(rows(false, true));
  const readOnly = view.container.querySelectorAll("[data-overview-item-preview]")[1];
  expect(
    readOnly?.querySelector("[data-overview-detail-action],button[aria-haspopup=menu]"),
  ).toBeNull();
  view.rerender(rows(true, true));
  expect(readOnly?.querySelector("[data-reserved-edit]")).toBeNull();
});

it("does not add a pencil slot to a record open for reading", async () => {
  const user = userEvent.setup();
  const view = render(rows(false));
  view.rerender(rows(false, false, "restored"));
  const action = "[data-overview-detail-action]";
  const target = screen
    .getByRole("button", { name: /^Read only:/u })
    .closest("[data-overview-item-preview]");
  expect(target?.querySelector(action)).toBeVisible();
  view.rerender(rows(true));
  expect(target?.querySelector("[data-reserved-edit]")).toBeInTheDocument();
  const reader = screen.getByRole("button", { name: /^Read only:/u });
  await user.click(reader);
  expect(await screen.findByRole("dialog")).toBeVisible();
  const row = reader.closest("[data-overview-item-preview]");
  expect(row).toHaveAttribute("data-open", "true");
  expect(row?.querySelector(action)).toBeNull();
  expect(row?.querySelector("[data-reserved-edit]")).toBeNull();
  view.rerender(rows(false, false, "restored"));
  expect(row?.querySelector(action)).toBeNull();
  view.rerender(rows(true));
  expect(row).toHaveAttribute("data-open", "true");
  expect(row?.querySelector("[data-reserved-edit]")).toBeNull();
});

it("preserves the phone menu for a restorable record without an edit action", () => {
  showOnPhone();
  const view = render(rows(false));
  const row = view.container.querySelectorAll("[data-overview-item-preview]")[2];
  const menu = "button[aria-haspopup=menu]";
  expect(row?.querySelector(menu)).toBeVisible();
  view.rerender(rows(true));
  expect(row?.querySelector(menu)).toBeNull();
  expect(row?.querySelector("[data-reserved-edit]")).toHaveAttribute("aria-hidden", "true");
  view.rerender(rows(false));
  expect(row?.querySelector(menu)).toBeVisible();
});

it.each(["removed", "submitted"])("drops a suspended pencil when the action is %s", (state) => {
  const view = render(rows(false));
  const slot = "[data-reserved-edit]";
  view.rerender(rows(true));
  expect(view.container.querySelector(slot)).toBeInTheDocument();
  view.rerender(rows(true, false, state));
  expect(view.container.querySelector(slot)).toBeNull();
});

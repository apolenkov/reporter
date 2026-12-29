// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { PhoneObject } from "./catalog-phone";

const props = {
  title: "Weekly report for all departments",
  details: "Operations · Alice L.",
  notice: "Two stages",
  toggleId: "toggle",
  panelId: "panel",
  expanded: false,
  showDetails: false,
  toggle: vi.fn(),
  edit: vi.fn(),
  archive: { key: "archive", label: "Archive", onSelect: vi.fn() },
};

it("retains the accessible name and restores details on expansion", () => {
  const { rerender } = render(<PhoneObject {...props} />);
  const toggle = screen.getByRole("button", {
    expanded: false,
    name: /^Weekly report for all departments/u,
  });
  expect(toggle).toHaveAttribute("aria-controls", props.panelId);
  expect(screen.getByText(props.title)).toHaveClass("truncate");
  expect(toggle).toHaveAccessibleName(/Operations · Alice L.*Two stages/u);
  expect(screen.getByText(props.details)).toHaveClass("sr-only");
  fireEvent.click(toggle);
  expect(props.toggle).toHaveBeenCalledOnce();
  rerender(<PhoneObject {...props} expanded />);
  expect(screen.getByText(props.title)).not.toHaveClass("sr-only");
  expect(screen.getByText(props.details)).not.toHaveClass("sr-only");
  expect(toggle).toHaveAttribute("aria-expanded", "true");
});

it("keeps one long word on a single truncated line with the full accessible name", () => {
  const { rerender } = render(
    <PhoneObject {...props} title="Supercalifragilisticexpialidocious" />,
  );
  const toggle = screen.getByRole("button", {
    expanded: false,
    name: /^Supercalifragilisticexpialidocious/u,
  });
  const line = screen.getByText("Supercalifragilisticexpialidocious");
  expect(line).toHaveClass("block", "truncate");
  expect(line).not.toHaveClass("sr-only");
  rerender(<PhoneObject {...props} title="Supercalifragilisticexpialidocious" expanded />);
  expect(toggle).toHaveAccessibleName(/Supercalifragilisticexpialidocious/u);
  expect(screen.getByText("Supercalifragilisticexpialidocious")).not.toHaveClass("sr-only");
});

it("keeps concurrent warnings in the collapsed row", () => {
  render(
    <PhoneObject {...props} showDetails details="Groups unavailable" notice="Stages unavailable" />,
  );
  expect(screen.getByText("Groups unavailable")).not.toHaveClass("sr-only");
  expect(screen.getByText("Stages unavailable")).toBeVisible();
});

it("opens phone actions within the main landmark without hiding the page", async () => {
  render(
    <main id="main-content">
      <PhoneObject {...props} />
    </main>,
  );
  const main = screen.getByRole("main");
  const trigger = main.querySelector("button[aria-haspopup=menu]");
  if (!(trigger instanceof HTMLButtonElement)) throw new TypeError("Missing object menu");
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  const menu = await screen.findByRole("menu");
  expect(main).toContainElement(menu);
  expect(trigger.closest('[aria-hidden="true"]')).toBeNull();
  expect(screen.getByRole("menuitem", { name: "Edit" })).toBeVisible();
  expect(screen.getByRole("menuitem", { name: "Archive" })).toBeVisible();
});

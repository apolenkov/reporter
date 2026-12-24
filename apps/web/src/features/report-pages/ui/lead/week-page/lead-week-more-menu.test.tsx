// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createPortal } from "react-dom";
import { describe, expect, it } from "vitest";

import { LeadWeekMoreMenu } from "./lead-week-more-menu";

function renderMenu() {
  render(
    <>
      <LeadWeekMoreMenu>
        <button type="button">Inside</button>
        {createPortal(<button type="button">Portaled</button>, document.body)}
      </LeadWeekMoreMenu>
      <button type="button">Outside</button>
    </>,
  );
  return screen.getByTestId("lead-week-more");
}

const summary = () => screen.getByTitle("More report actions");

describe("lead week more menu", () => {
  it("opens from its named summary and closes on Escape with focus back", async () => {
    const user = userEvent.setup();
    const menu = renderMenu();
    expect(summary()).toHaveAccessibleName("More report actions");

    await user.click(summary());
    expect(menu).toHaveAttribute("open");
    screen.getByRole("button", { name: "Inside" }).focus();
    await user.keyboard("{Escape}");

    expect(menu).not.toHaveAttribute("open");
    expect(summary()).toHaveFocus();
  });

  it("closes on a press outside", async () => {
    const user = userEvent.setup();
    const menu = renderMenu();

    await user.click(summary());
    await user.click(screen.getByRole("button", { name: "Outside" }));

    expect(menu).not.toHaveAttribute("open");
  });

  it("stays open for a press or Escape in a portaled layer", async () => {
    const user = userEvent.setup();
    const menu = renderMenu();

    await user.click(summary());
    await user.click(screen.getByRole("button", { name: "Portaled" }));
    await user.keyboard("{Escape}");

    expect(menu).toHaveAttribute("open");
  });
});

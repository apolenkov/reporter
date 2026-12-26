// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Button } from "../button";

afterEach(cleanup);

it("keeps the spinner out of the line and the current label accessible", () => {
  const view = render(<Button>Retry</Button>);
  const button = screen.getByRole("button", { name: "Retry" });
  expect(button.querySelector("svg")).toBeNull();
  expect(button.querySelector("[data-reserve-label]")).toBeNull();
  view.rerender(<Button busy>Retry</Button>);
  expect(screen.getByRole("button", { name: "Retry", busy: true })).toBe(button);
  const spinner = button.querySelector("svg");
  expect(spinner?.classList.contains("absolute")).toBe(true);
  expect(spinner?.getAttribute("aria-hidden")).toBe("true");
  expect(button.textContent).toBe("Retry");
});

it("preserves an existing icon and label without adding a second flex gap", () => {
  render(
    <Button busy>
      <svg aria-hidden="true" />
      Save
    </Button>,
  );
  const button = screen.getByRole("button", { name: "Save" });
  expect(button.querySelectorAll("svg:not(.absolute)")).toHaveLength(1);
  expect(button.querySelector("svg.absolute.animate-spin")).not.toBeNull();
});

it("sizes the shared grid for both labels before and during a request", () => {
  const pendingLabel = "Saving your changes";
  const view = render(<Button pendingLabel={pendingLabel}>Save</Button>);
  const button = screen.getByRole("button", { name: "Save" });
  const reserved = () =>
    [...button.querySelectorAll<HTMLElement>("[data-reserve-label]")].map(
      (node) => node.dataset.reserveLabel,
    );
  expect(reserved()).toEqual(["Save", pendingLabel]);
  expect(button.querySelector('[data-reserve-label="Saving your changes"].ps-6')).not.toBeNull();
  view.rerender(
    <Button busy pendingLabel={pendingLabel}>
      Save
    </Button>,
  );
  expect(button.querySelector("svg.size-4.animate-spin:not(.absolute)")).not.toBeNull();
  expect(button.querySelector('[data-button-content] [class*="opacity-"]')).toBeNull();
  expect(screen.getByRole("button", { name: pendingLabel })).toBe(button);
  expect(reserved()).toEqual(["Save", pendingLabel]);
  expect(button.querySelector("[data-button-content]")?.classList.contains("row-start-1")).toBe(
    true,
  );
});

it("keeps an icon-only spinner in the original icon slot", () => {
  render(<Button busy size="icon" aria-label="Refresh" />);
  const button = screen.getByRole("button", { name: "Refresh" });
  expect(button.querySelector("svg.animate-spin")).not.toBeNull();
  expect(button.querySelector(".absolute")).toBeNull();
});

it("fits a replacement icon into the space vacated by the original", () => {
  render(
    <Button busy replacesIcon>
      Refresh results
    </Button>,
  );
  const button = screen.getByRole("button", { name: "Refresh results" });
  expect(button.querySelectorAll("svg")).toHaveLength(1);
  expect(button.querySelector("svg.absolute")).toBeNull();
});

it("reserves the original compound label without announcing it while busy", () => {
  render(
    <Button busy pendingLabel="Sent">
      <svg aria-hidden="true" />
      Send a message
    </Button>,
  );
  const button = screen.getByRole("button", { name: "Sent" });
  expect(button.querySelector('[aria-hidden="true"].invisible.flex')?.textContent).toBe(
    "Send a message",
  );
});

it("inherits the alignment of a left-aligned action through both wrappers", () => {
  render(
    <Button className="justify-start px-0 text-left" reserveLabels={["Remind", "Requesting"]}>
      Remind
    </Button>,
  );
  const content = screen
    .getByRole("button", { name: "Remind" })
    .querySelector("[data-button-content]");
  expect(content?.classList.contains("[justify-content:inherit]")).toBe(true);
  expect(content?.parentElement?.classList.contains("[justify-content:inherit]")).toBe(true);
});

it.each(["xs", "sm", "default", "touch"] as const)(
  "centers the full indicator over a transparent %s label",
  (size) => {
    render(
      <Button size={size} busy>
        Restore
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Restore", busy: true });
    expect(button.querySelector("svg.size-4.absolute.inset-0.m-auto")).not.toBeNull();
    expect(button.querySelector(".opacity-0")?.textContent).toBe("Restore");
  },
);

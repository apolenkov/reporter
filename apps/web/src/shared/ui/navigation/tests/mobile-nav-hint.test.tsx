// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileNav } from "../mobile-nav";

const IDENTITY = {
  role: "lead",
  initials: "TU",
  userName: "Test User",
  department: "Alpha",
} as const;

describe("MobileNav menu trigger hint", () => {
  it("keeps the accessible name without a native title and opens the sheet from the keyboard", async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MobileNav links={[]} {...IDENTITY} />
      </QueryClientProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Open navigation menu" });
    expect(trigger).not.toHaveAttribute("title");
    expect(trigger).not.toHaveAttribute("aria-label", "Menu");

    trigger.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Menu");

    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog", { name: "Menu" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });

  it("leaves no hint open after a touch closes the menu", async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MobileNav links={[]} {...IDENTITY} />
      </QueryClientProvider>,
    );
    const trigger = screen.getByRole("button", { name: "Open navigation menu" });

    await user.pointer({ keys: "[TouchA]", target: trigger });
    expect(await screen.findByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    await user.pointer({
      keys: "[TouchA]",
      target: screen.getByRole("button", { name: "Close" }),
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("Build information", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["", "", "Unknown build"],
    ["a1b2c3d4 · 28.12 00:02", "", "Build a1b2c3d4 · 28.12 00:02 MSK"],
    ["a1b2c3d4 · 28.12 00:02", "1", "Build a1b2c3d4 · 28.12 00:02 MSK · local changes"],
  ])("shows %s only in the account menu (changed: %s)", async (stamp, changed, expected) => {
    vi.stubEnv("WR_BUILD_STAMP", stamp);
    vi.stubEnv("WR_BUILD_CHANGED", changed);
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MobileNav links={[]} {...IDENTITY} />
      </QueryClientProvider>,
    );
    expect(screen.queryByText(expected)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const build = await screen.findByText(expected);
    expect(build).toBeVisible();
    expect(build).toHaveClass("[:root:has(agentation-toolbar)_&]:pr-14");
  });
});

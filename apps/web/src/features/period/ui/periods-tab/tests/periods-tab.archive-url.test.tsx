// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { archivedRow, openRow, renderTab } from "../periods-tab.test-harness";

// Finding 17·admin1-9: the archive section opens through the page address,
// so an archive view of the periods tab can be shared by a link.
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

function lastUrl(): string {
  const call = navigation.replace.mock.calls.at(-1);
  expect(call).toBeDefined();
  return String(call?.[0]);
}

describe("PeriodsTab — archive in the page address", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("keeps the archive collapsed in the default view", async () => {
    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeInTheDocument();
    });
    expect(screen.queryByTestId("periods-archive-body")).not.toBeInTheDocument();
  });

  it("expands the archive straight from a shared link", async () => {
    navigation.search = "tab=periods&periodsArchive=archived";
    renderTab();

    expect(await screen.findByTestId(`periods-archive-row-${archivedRow.id}`)).toBeInTheDocument();
    expect(screen.getByTestId("periods-archive-body")).toBeInTheDocument();
    expect(screen.getByTestId("periods-archive-toggle")).toHaveAttribute("aria-expanded", "true");
  });

  it("writes the opened archive to the address on toggle", async () => {
    const user = userEvent.setup();
    navigation.search = "tab=periods";
    renderTab();

    await user.click(screen.getByTestId("periods-archive-toggle"));

    expect(await screen.findByTestId(`periods-archive-row-${archivedRow.id}`)).toBeInTheDocument();
    const url = new URLSearchParams(lastUrl().slice("/admin?".length));
    expect(url.get("periodsArchive")).toBe("archived");
    expect(url.get("tab")).toBe("periods");

    await user.click(screen.getByTestId("periods-archive-toggle"));
    // Collapsing again removes the parameter, keeping the tab.
    expect(lastUrl()).toBe("/admin?tab=periods");
    expect(screen.queryByTestId("periods-archive-body")).not.toBeInTheDocument();
  });

  it("ignores an unknown archive value from the address", async () => {
    navigation.search = "tab=periods&periodsArchive=trash";
    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeInTheDocument();
    });
    expect(screen.queryByTestId("periods-archive-body")).not.toBeInTheDocument();
  });
});

import "@testing-library/jest-dom/vitest";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { openRow, publishedFresh, renderTab } from "../periods-tab.test-harness";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("Active period search", () => {
  it("does not claim active periods are absent when search hides existing rows", async () => {
    const user = userEvent.setup();
    renderTab({ active: [{ ...openRow, weekLabel: "Kickoff" }, publishedFresh] });
    await screen.findByTestId(`periods-active-row-${openRow.id}`);

    const search = screen.getByTestId("periods-search");
    await user.type(search, "Kickoff");
    expect(screen.getByText("1 active")).toBeVisible();
    expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeVisible();
    await user.type(search, " unmatched");
    expect(screen.queryByTestId(`periods-active-row-${openRow.id}`)).not.toBeInTheDocument();
    expect(screen.queryByText("No active periods.")).not.toBeInTheDocument();
    expect(screen.getByText("No active periods match the search.")).toBeVisible();
    expect(screen.getByText("0 active")).toBeVisible();
    await user.clear(search);
    expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeVisible();
    expect(screen.getByTestId(`periods-active-row-${publishedFresh.id}`)).toBeVisible();
    expect(screen.getByText("2 active")).toBeVisible();
    expect(screen.queryByTestId("periods-active-empty")).not.toBeInTheDocument();
  });

  it("keeps the setup message when there are no active periods to search", async () => {
    renderTab({ active: [] });
    const empty = await screen.findByTestId("periods-active-empty");
    await userEvent.setup().type(screen.getByTestId("periods-search"), "week");
    expect(empty).toHaveTextContent("No active periods.");
    expect(within(empty).getByRole("button", { name: "Add period" })).toBeVisible();
  });
});

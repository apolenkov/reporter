// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminProductView } from "../../model/admin-types/admin-types";
import {
  INACTIVE_LEAD_ID,
  inactiveLead,
  mockLead,
  mockProduct,
  renderTab,
  secondProduct,
} from "../jobs-tab/products-tab.fixtures";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

function lastQuery(): URLSearchParams {
  const call = navigation.replace.mock.calls.at(-1);
  expect(call).toBeDefined();
  const url = String(call?.[0]);
  expect(url.startsWith("/admin?")).toBe(true);
  return new URLSearchParams(url.slice("/admin?".length));
}

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

describe("ProductsTab — filters and URL state", () => {
  const alphaProduct: AdminProductView = { ...mockProduct, id: "p-a", name: "Alpha Tool" };
  const betaProduct: AdminProductView = {
    ...secondProduct,
    id: "p-b",
    name: "Beta Tool",
    leadOwnerId: INACTIVE_LEAD_ID,
  };
  const ownership = [
    { productId: "p-a", group: { id: "g-alpha", name: "Alpha" } },
    { productId: "p-b", group: { id: "g-beta", name: "Beta" } },
  ];
  const counts = [
    { projectId: "p-a", count: 7 },
    { projectId: "p-b", count: 0 },
  ];

  function renderFilteredTab() {
    renderTab({
      products: [alphaProduct, betaProduct],
      users: [mockLead, inactiveLead],
      fetchOwnership: () => ownership,
      counts,
    });
  }

  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("clears a product link and the tab filters in one update", async () => {
    navigation.search =
      "tab=products&product=missing&productsSearch=missing&productsSort=unassigned&usersRole=head";
    renderTab({ products: [mockProduct], productFilter: "missing" });
    fireEvent.click(await screen.findByRole("button", { name: "Reset filters" }));
    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(lastQuery().get("product")).toBeNull();
    expect(lastQuery().get("productsSearch")).toBeNull();
    expect(lastQuery().get("usersRole")).toBe("head");
    expect(lastQuery().get("productsSort")).toBe("unassigned");
  });

  it.each(["productsUnassigned", "productsSort"])(
    "waits for stage counts before showing the results of %s",
    async (key) => {
      navigation.search = `tab=products&${key}=unassigned`;
      const pending = Promise.withResolvers<typeof counts>();
      renderTab({ products: [alphaProduct, betaProduct], counts: pending.promise });
      expect(screen.getByRole("status")).toHaveTextContent(/Stages are still loading/);
      expect(screen.queryByText("Alpha Tool")).not.toBeInTheDocument();
      expect(screen.queryByText("Beta Tool")).not.toBeInTheDocument();
      expect(screen.queryByText("No objects match the search.")).not.toBeInTheDocument();
      pending.resolve(counts);
      expect(await screen.findByText("Beta Tool")).toBeInTheDocument();
    },
  );

  it("reports a failed stage query instead of showing a false match or empty result", async () => {
    navigation.search = "tab=products&productsUnassigned=unassigned";
    renderTab({ products: [alphaProduct, betaProduct], countsError: true });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load stage assignment counts",
    );
    expect(screen.queryByText("Beta Tool")).not.toBeInTheDocument();
    expect(screen.queryByText("No objects match the search.")).not.toBeInTheDocument();
  });

  it("shows only objects without stages from a saved filter link", async () => {
    navigation.search = "tab=products&productsUnassigned=unassigned";
    renderTab({
      products: [alphaProduct, betaProduct],
      counts: [{ projectId: alphaProduct.id, count: 1 }],
    });
    expect(await screen.findByTestId("product-stage-count")).toHaveTextContent("No stages");
    expect(screen.getByText("Beta Tool")).toBeInTheDocument();
    expect(screen.queryByText("Alpha Tool")).not.toBeInTheDocument();
  });

  it("restores lead, group and no-stage filters from a shared link", async () => {
    navigation.search =
      "tab=products&productsLead=u-lead-inactive&productsGroup=g-beta&productsUnassigned=unassigned";

    renderFilteredTab();

    expect(screen.getByRole("combobox", { name: "Filter by reporter" })).toHaveValue(
      INACTIVE_LEAD_ID,
    );
    expect(screen.getByRole("combobox", { name: "Filter by stage count" })).toHaveValue(
      "unassigned",
    );
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "Filter by group" })).toHaveValue("g-beta");
    });
    await waitFor(() => {
      expect(screen.queryByText("Alpha Tool")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Beta Tool")).toBeInTheDocument();
    // The default «Active» archive scope already hides archived products: it counts.
    expect(screen.getByRole("button", { name: "Filters (4)" })).toBeInTheDocument();
  });

  it("filters by zero stages, group and lead through the URL", async () => {
    renderFilteredTab();
    await screen.findByText("7 required stages");
    await waitFor(() => {
      expect(
        screen
          .getByRole("combobox", { name: "Filter by group" })
          .querySelector('option[value="g-alpha"]'),
      ).not.toBeNull();
    });

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by stage count" }), {
      target: { value: "unassigned" },
    });
    await waitFor(() => {
      expect(screen.queryByText("Alpha Tool")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Beta Tool")).toBeInTheDocument();
    expect(lastQuery().get("productsUnassigned")).toBe("unassigned");

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by stage count" }), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Filter by group" }), {
      target: { value: "g-alpha" },
    });
    await waitFor(() => {
      expect(screen.queryByText("Beta Tool")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Alpha Tool")).toBeInTheDocument();
    expect(lastQuery().get("productsGroup")).toBe("g-alpha");

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by group" }), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Filter by reporter" }), {
      target: { value: "u-lead-inactive" },
    });
    await waitFor(() => {
      expect(screen.queryByText("Alpha Tool")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Beta Tool")).toBeInTheDocument();
    expect(lastQuery().get("productsLead")).toBe("u-lead-inactive");
  });

  it("ignores unknown filter values from the address", () => {
    navigation.search =
      "tab=products&productsLead=ghost&productsGroup=ghost&productsUnassigned=bogus";

    renderFilteredTab();

    expect(screen.getByRole("combobox", { name: "Filter by reporter" })).toHaveValue("all");
    expect(screen.getByRole("combobox", { name: "Filter by group" })).toHaveValue("all");
    expect(screen.getByRole("combobox", { name: "Filter by stage count" })).toHaveValue("all");
    expect(screen.getByText("Alpha Tool")).toBeInTheDocument();
    expect(screen.getByText("Beta Tool")).toBeInTheDocument();
  });

  it("keeps one local search field and describes only what the list offers", () => {
    renderFilteredTab();

    expect(screen.getAllByRole("searchbox")).toHaveLength(1);
    expect(screen.getByTestId("products-local-search")).toHaveAccessibleName("Search objects");
    expect(screen.queryByText("Search reports")).not.toBeInTheDocument();
    expect(screen.getByTestId("products-tab-header")).not.toHaveTextContent(/global search/i);
  });

  it("hides stage notices and disables the stage filter while counts load", async () => {
    const counts = Promise.withResolvers<readonly { projectId: string; count: number }[]>();
    renderTab({ products: [mockProduct], counts: counts.promise });

    const filter = screen.getByRole("combobox", { name: "Filter by stage count" });
    expect(filter).toBeDisabled();
    expect(screen.getByText(/stages are still loading/i)).toBeInTheDocument();
    expect(screen.queryByTestId("product-stage-count")).not.toBeInTheDocument();

    counts.resolve([{ projectId: mockProduct.id, count: 3 }]);
    expect(await screen.findByTestId("product-stage-count")).toHaveTextContent("3 required stages");
    await waitFor(() => {
      expect(filter).toBeEnabled();
    });
  });

  it("distinguishes zero required stages from a full set", async () => {
    renderFilteredTab();
    expect(await screen.findByText("7 required stages")).toBeInTheDocument();
    expect(screen.getAllByTestId("product-stage-count").map((node) => node.textContent)).toEqual([
      "7 required stages",
      "No stages",
    ]);
  });
});

describe("ProductsTab — sorting", () => {
  const alpha: AdminProductView = { ...mockProduct, id: "p-sort-a", name: "Alpha Tool" };
  const beta: AdminProductView = {
    ...secondProduct,
    id: "p-sort-b",
    name: "Beta Tool",
    leadOwnerId: INACTIVE_LEAD_ID,
  };
  const ownership = [
    { productId: "p-sort-a", group: { id: "g-alpha", name: "Alpha" } },
    { productId: "p-sort-b", group: { id: "g-beta", name: "Beta" } },
  ];
  const counts = [
    { projectId: "p-sort-a", count: 7 },
    { projectId: "p-sort-b", count: 2 },
  ];

  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  function renderSortTab(): void {
    renderTab({
      products: [beta, alpha],
      users: [mockLead, inactiveLead],
      fetchOwnership: () => ownership,
      counts,
    });
  }

  function rowOrder(): string[] {
    return screen
      .getAllByRole("button", { name: /^Edit (?:Alpha|Beta) Tool$/ })
      .map((button) => (button.getAttribute("aria-label") ?? "").replace("Edit ", ""));
  }

  it("lists products by name by default, and by ascending stage count on request", async () => {
    renderSortTab();

    await waitFor(() => {
      expect(rowOrder()).toEqual(["Alpha Tool", "Beta Tool"]);
    });
    const sort = screen.getByRole("combobox", { name: "Sort objects" });
    expect(sort).toHaveValue("name");

    fireEvent.change(sort, { target: { value: "unassigned" } });
    await waitFor(() => {
      expect(rowOrder()).toEqual(["Beta Tool", "Alpha Tool"]);
    });
    expect(lastQuery().get("productsSort")).toBe("unassigned");

    fireEvent.change(sort, { target: { value: "name" } });
    await waitFor(() => {
      expect(rowOrder()).toEqual(["Alpha Tool", "Beta Tool"]);
    });
  });

  it("restores the sort order from a shared link", async () => {
    navigation.search = "tab=products&productsSort=unassigned";
    renderSortTab();

    expect(screen.getByRole("combobox", { name: "Sort objects" })).toHaveValue("unassigned");
    // The stage counts the order depends on arrive after the first render.
    await waitFor(() => {
      expect(rowOrder()).toEqual(["Beta Tool", "Alpha Tool"]);
    });
  });
});

describe("ProductsTab — archive dialog focus", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it.each(["cancel", "escape"] as const)(
    "returns focus to the row menu button after %s",
    async (how) => {
      renderTab();
      const user = userEvent.setup();
      const trigger = screen.getByRole("button", {
        name: `More actions for ${mockProduct.name}`,
      });
      await user.click(trigger);
      await user.click(screen.getByRole("menuitem", { name: "Archive" }));

      const dialog = await screen.findByRole("alertdialog");
      if (how === "cancel") {
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      } else {
        fireEvent.keyDown(document, { key: "Escape" });
      }
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    },
  );
});

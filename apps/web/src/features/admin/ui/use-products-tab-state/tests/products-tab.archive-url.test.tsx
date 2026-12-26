// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminProductView } from "../../../model/admin-types/admin-types";
import { mockProduct, renderTab, secondProduct } from "../../jobs-tab/products-tab.fixtures";

// The products archive became an address-backed scope,
// the same rule the groups tab already followed.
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

function lastQuery(): URLSearchParams {
  const call = navigation.replace.mock.calls.at(-1);
  expect(call).toBeDefined();
  const url = String(call?.[0]);
  expect(url.startsWith("/admin?")).toBe(true);
  return new URLSearchParams(url.slice("/admin?".length));
}

function lastUrl(): string {
  return String(navigation.replace.mock.calls.at(-1)?.[0]);
}

const activeProduct: AdminProductView = { ...mockProduct, name: "Active Tool" };
const archivedProduct: AdminProductView = {
  ...secondProduct,
  name: "Old Tool",
  status: "archived",
};

function renderCatalog(): void {
  renderTab({ products: [activeProduct, archivedProduct] });
}

describe("ProductsTab — archive scope in the page address", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("keeps the archived list out of the default active view", async () => {
    renderCatalog();

    expect(await screen.findByText("Active Tool")).toBeInTheDocument();
    expect(screen.queryByText("Old Tool")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Archived (1)" })).not.toBeInTheDocument();
  });

  it("surfaces a deep-linked archived product the default active scope would hide", async () => {
    renderTab({ products: [activeProduct, archivedProduct], productFilter: archivedProduct.id });

    expect(await screen.findByText("Old Tool")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Archived (1)" })).toBeInTheDocument();
    // The empty active container steps aside: the deep link named an archived product.
    expect(screen.queryByTestId("products-table")).not.toBeInTheDocument();
  });

  it("opens the archive straight from a shared link", async () => {
    navigation.search = "tab=products&productsArchive=archived";
    renderCatalog();

    expect(await screen.findByRole("heading", { name: "Archived (1)" })).toBeInTheDocument();
    expect(screen.getByText("Old Tool")).toBeInTheDocument();
    expect(screen.queryByText("Active Tool")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by archive status" })).toHaveValue(
      "archived",
    );
  });

  it("shows both lists only for the all scope", async () => {
    navigation.search = "tab=products&productsArchive=all";
    renderCatalog();

    expect(await screen.findByRole("heading", { name: "Archived (1)" })).toBeInTheDocument();
    expect(screen.getByText("Active Tool")).toBeInTheDocument();
    expect(screen.getByText("Old Tool")).toBeInTheDocument();
  });

  it("keeps the other filters and the tab when the scope is shared", async () => {
    navigation.search = "tab=products&productsSearch=Tool&productsArchive=archived";
    renderCatalog();

    expect(await screen.findByRole("heading", { name: "Archived (1)" })).toBeInTheDocument();
    expect(screen.getByTestId("products-local-search")).toHaveValue("Tool");
  });

  it("writes a scope change to the address and drops the default", async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText("Active Tool");

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by archive status" }),
      "archived",
    );

    expect(await screen.findByRole("heading", { name: "Archived (1)" })).toBeInTheDocument();
    expect(lastQuery().get("productsArchive")).toBe("archived");

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by archive status" }),
      "active",
    );
    // The scope was the only field set, so the query string clears entirely.
    expect(lastUrl()).toBe("/admin");
  });

  it("counts every archive scope but the whole list among the active filters", async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText("Active Tool");

    // The default «Active» scope already hides archived products: it counts.
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by archive status" }),
      "all",
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Filters (0)" })).toBeInTheDocument();
    });
  });

  it("ignores an unknown scope from the address", async () => {
    navigation.search = "tab=products&productsArchive=trash";
    renderCatalog();

    expect(await screen.findByText("Active Tool")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Archived (1)" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by archive status" })).toHaveValue(
      "active",
    );
  });

  it("shows a calm empty state when the archive scope matches nothing", async () => {
    navigation.search = "tab=products&productsArchive=archived";
    renderTab({ products: [activeProduct] });

    expect(await screen.findByTestId("products-archived-empty")).toHaveTextContent(
      "No archived products yet.",
    );
  });
});

it("keeps the creation action when all products are archived by default", () => {
  navigation.search = "tab=products";
  renderTab({ products: [archivedProduct] });
  const list = screen.getByTestId("products-table");
  expect(list).toHaveTextContent("Add product");
  expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
});

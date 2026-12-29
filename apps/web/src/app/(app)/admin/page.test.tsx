// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../features/admin", () => ({
  ADMIN_TAB_LABELS: { users: "Users", products: "Products" },
  ADMIN_TAB_GROUPS: [{ id: "catalog", tabs: ["users", "products"] }],
  AdminPageHeading: () => <h1>Admin</h1>,
  AdminPanel: ({
    activeTab,
    productFilter,
  }: {
    activeTab: string;
    productFilter: string | null;
  }) => (
    <div
      data-testid="admin-panel"
      data-active-tab={activeTab}
      data-product-filter={productFilter ?? ""}
    />
  ),
  AdminTabLabel: ({ tab }: { tab: string }) => <span>{tab}</span>,
  AdminTabsMobileSelect: () => null,
  AdminTabGroupLabel: () => null,
  AdminTabsNavLabel: () => "Admin sections",
  isAdminTab: (value: string) => ["users", "products", "groups", "jobs"].includes(value),
  JobsTabLabel: () => null,
}));
vi.mock("../../../features/review/ui/reopen-tab-label", () => ({
  ReopenTabLabel: () => null,
}));

import AdminPage from "./page";

async function renderPage(searchParams: Record<string, string | string[] | undefined>) {
  render(await AdminPage({ searchParams: Promise.resolve(searchParams) }));
  return screen.getByTestId("admin-panel");
}

describe("AdminPage — query parameters", () => {
  it("keeps the queue explanation visible on phones", async () => {
    const panel = await renderPage({ tab: "jobs" });
    expect(panel.parentElement).not.toHaveClass("max-sm:[&_[data-tab-intro]]:sr-only");
  });

  it("hides the generic group introduction on phones", async () => {
    const panel = await renderPage({ tab: "groups" });
    expect(panel.parentElement).toHaveClass("max-sm:[&_[data-tab-intro]]:sr-only");
  });

  it.each(["products", "activities"])("opens the object catalog for %s", async (tab) => {
    const panel = await renderPage({ tab, filter: "product-7" });
    expect(panel.parentElement).toHaveClass("max-sm:[&_[data-tab-intro]]:sr-only");
    expect(panel).toHaveAttribute("data-active-tab", "products");
    expect(panel).toHaveAttribute("data-product-filter", "product-7");
  });

  it("drops tab-specific filters from tab links", async () => {
    await renderPage({ tab: "users", usersRole: "lead", usersSearch: "alice" });

    expect(screen.getByRole("link", { name: /products/i })).toHaveAttribute(
      "href",
      "/admin?tab=products",
    );
  });

  it("ignores repeated filter values", async () => {
    const panel = await renderPage({
      tab: "products",
      filter: ["product-7", "product-8"],
    });
    expect(panel).toHaveAttribute("data-active-tab", "products");
    expect(panel).toHaveAttribute("data-product-filter", "");
  });
});

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminProductView } from "../../model/admin-types/admin-types";
import {
  INACTIVE_LEAD_ID,
  inactiveLead,
  LEAD_ID,
  mockLead,
  mockProduct,
  openAddAndPickLead,
  PRODUCT_ID,
  renderTab,
  SECOND_PRODUCT_ID,
  secondProduct,
} from "../jobs-tab/products-tab.fixtures";
import { ProductsTab } from "./products-tab";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

// Mock heavy child components so their own queries don't pollute the
// environment. We stub them with lightweight divs that preserve any
// data-testid attributes the parent tree might depend on.
vi.mock("../jobs-tab/product-group-chips", () => ({
  ProductGroupChips: () => <div data-testid="product-group-chips-stub" />,
}));

vi.mock("../stage-assignments/stage-assignment-editor", () => ({
  StageAssignmentEditor: () => <div data-testid="stage-assignment-editor-stub" />,
}));

vi.mock("../../../../shared/ui/search/search-input", () => ({
  SearchInput: () => <div data-testid="search-input-stub" />,
}));

vi.mock("../../../../shared/ui/dialogs/confirm-delete-dialog", () => ({
  ConfirmDeleteDialog: ({
    open,
    onCancel,
  }: {
    readonly open: boolean;
    readonly onCancel: () => void;
  }) =>
    open ? (
      <div data-testid="confirm-delete-dialog">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    ) : null,
}));

describe("ProductsTab — group ownership", () => {
  it("loads every row's owning group with one batched query", async () => {
    const fetchOwnership = vi.fn(() => []);
    renderTab({
      products: [mockProduct, secondProduct],
      fetchOwnership,
    });

    await waitFor(() => {
      expect(screen.getAllByTestId("product-group-chips-stub")).toHaveLength(2);
      expect(fetchOwnership).toHaveBeenCalledTimes(1);
    });
  });
});

describe("ProductsTab — deep-link panel state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auto-expands the deep-linked product on initial load", () => {
    renderTab({ productFilter: PRODUCT_ID });

    expect(
      screen.getByRole("button", {
        name: `Collapse stage assignments for ${mockProduct.name}`,
      }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("stage-assignment-editor-stub")).toBeInTheDocument();
  });

  it("keeps a manually collapsed deep-linked product closed after a refetch", async () => {
    const user = userEvent.setup();
    const products = [mockProduct];
    const { rerender } = renderTab({ products, productFilter: PRODUCT_ID });

    await user.click(
      screen.getByRole("button", {
        name: `Collapse stage assignments for ${mockProduct.name}`,
      }),
    );

    rerender(
      <ProductsTab
        products={products.map((product) => ({ ...product }))}
        users={[mockLead]}
        productFilter={PRODUCT_ID}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: `Expand stage assignments for ${mockProduct.name}`,
      }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("stage-assignment-editor-stub")).not.toBeInTheDocument();
  });

  it("auto-expands and guards a genuinely new deep-link target", async () => {
    const user = userEvent.setup();
    const products = [mockProduct, secondProduct];
    const { rerender } = renderTab({ products, productFilter: PRODUCT_ID });

    await user.click(
      screen.getByRole("button", {
        name: `Collapse stage assignments for ${mockProduct.name}`,
      }),
    );
    rerender(
      <ProductsTab products={products} users={[mockLead]} productFilter={SECOND_PRODUCT_ID} />,
    );

    const secondProductToggle = screen.getByRole("button", {
      name: `Collapse stage assignments for ${secondProduct.name}`,
    });
    expect(secondProductToggle).toHaveAttribute("aria-expanded", "true");

    await user.click(secondProductToggle);
    rerender(
      <ProductsTab
        products={products.map((product) => ({ ...product }))}
        users={[mockLead]}
        productFilter={SECOND_PRODUCT_ID}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: `Expand stage assignments for ${secondProduct.name}`,
      }),
    ).toHaveAttribute("aria-expanded", "false");
  });
});

describe("ProductsTab — Add/Edit dialog a11y", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Escape keydown on document closes the Add/Edit dialog", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: /add product/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Fire Escape on the document — the useEffect listener should close it.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Cancel button click closes the Add/Edit dialog", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: /add product/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clicking the backdrop closes the Add/Edit dialog", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: /add product/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByTestId("crud-sheet"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clicking inside the dialog (role=dialog) does NOT close it (stopPropagation)", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: /add product/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();

    // Click the inner dialog container itself — stopPropagation should
    // prevent the backdrop onClick from firing.
    await user.click(dialog);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("keeps the dialog open on Escape and backdrop click while Save is pending", async () => {
    const { captured } = renderTab({ products: [] });
    captured["admin.saveProject"]?.mutationFn.mockReturnValue(new Promise<never>(() => undefined));

    openAddAndPickLead();
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));

    await screen.findByRole("button", { name: "Saving…" });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("crud-sheet"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("locks the submitted draft while pending and unlocks it unchanged after failure", async () => {
    const deferred = Promise.withResolvers<unknown>();
    const { captured } = renderTab({ products: [] });
    captured["admin.saveProject"]?.mutationFn.mockReturnValue(deferred.promise);
    const user = userEvent.setup();

    openAddAndPickLead();
    const name = screen.getByLabelText(/product name/i);
    await user.click(screen.getByRole("button", { name: "Add product" }));

    await screen.findByRole("button", { name: "Saving…" });
    expect(name).toBeDisabled();
    await user.click(name);
    await user.keyboard("Unsent replacement");
    expect(name).toHaveValue("New Product");
    expect(captured["admin.saveProject"]?.calls[0]).toMatchObject({
      name: "New Product",
      leadId: LEAD_ID,
    });

    act(() => {
      deferred.reject(new Error("save failed"));
    });
    await waitFor(() => {
      expect(name).toBeEnabled();
    });
    expect(name).toHaveValue("New Product");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("ProductsTab — focus management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("moves focus to the product name when the dialog opens", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: /add product/i }));

    const input = screen.getByLabelText(/product name/i);
    // The shared dialog-focus hook moves focus to the first enabled control.
    expect(input).toHaveFocus();
  });

  it("focus returns to the trigger button after the dialog closes via Cancel", async () => {
    const user = userEvent.setup();
    renderTab();

    const addBtn = screen.getByRole("button", { name: /add product/i });
    addBtn.focus();
    await user.click(addBtn);

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(addBtn).toHaveFocus();
    });
  });

  it("focus returns to the trigger button after the dialog closes via Escape", async () => {
    const user = userEvent.setup();
    renderTab();

    const addBtn = screen.getByRole("button", { name: /add product/i });
    addBtn.focus();
    await user.click(addBtn);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(addBtn).toHaveFocus();
    });
  });
});

describe("ProductsTab — slide-capacity advisory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function ownedProducts(n: number): AdminProductView[] {
    return Array.from({ length: n }, (_, i) => ({
      id: `p-${String(i)}`,
      name: `Product ${String(i)}`,
      leadOwnerId: LEAD_ID,
      stages: [],
      status: "active" as const,
    }));
  }

  it("shows the over-capacity advisory at the recommended max; Save stays enabled once a lead is chosen", () => {
    renderTab({ products: ownedProducts(6) });

    openAddAndPickLead();

    expect(screen.getByTestId("lead-product-count")).toHaveTextContent("6 of 6 products");
    expect(screen.getByTestId("lead-product-overcap")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add product" })).toBeEnabled();
  });

  it("starts the add dialog with no preselected owner and blocks save until one is chosen", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await user.click(screen.getByRole("button", { name: /add product/i }));

    fireEvent.change(screen.getByLabelText(/product name/i), {
      target: { value: "New Product" },
    });

    // The owner select is unselected — an accidental save cannot bind the new
    // product to the first lead on the list even though the name is filled.
    const reporter = screen.getByLabelText(/^reporter$/i);
    expect(reporter).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Add product" }));
    expect(reporter).toHaveFocus();
    expect(reporter).toHaveAttribute("aria-invalid", "true");
    expect(captured["admin.saveProject"]?.mutationFn).not.toHaveBeenCalled();

    fireEvent.change(reporter, { target: { value: LEAD_ID } });
    expect(reporter).not.toHaveAttribute("aria-invalid");
  });

  it("shows no over-capacity advisory below the recommended ceiling", () => {
    renderTab({ products: ownedProducts(3) });

    openAddAndPickLead();

    expect(screen.getByTestId("lead-product-count")).toHaveTextContent("3 of 6 products");
    expect(screen.queryByTestId("lead-product-overcap")).not.toBeInTheDocument();
  });

  it("counts the lead's products from the FULL set, not a filtered view", () => {
    // productFilter narrows the visible list to a single product…
    renderTab({ products: ownedProducts(6), productFilter: "p-0" });

    openAddAndPickLead();

    // …but the advisory still counts all six products the lead owns.
    expect(screen.getByTestId("lead-product-count")).toHaveTextContent("6 of 6 products");
    expect(screen.getByTestId("lead-product-overcap")).toBeInTheDocument();
  });

  it("surfaces the stage-count query failure instead of showing zero counts", async () => {
    renderTab({ countsError: true });

    expect(await screen.findByText(/Could not load stage assignment counts/i)).toBeInTheDocument();
    expect(screen.queryByText(/\/7 stages/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("Stages unavailable").length).toBeGreaterThan(0);
  });
});

describe("ProductsTab — retained owner in edit dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renames a product while retaining its disabled deactivated owner without widening replacements", async () => {
    const user = userEvent.setup();
    const productWithInactiveOwner: AdminProductView = {
      ...mockProduct,
      leadOwnerId: INACTIVE_LEAD_ID,
    };
    const { captured } = renderTab({
      products: [productWithInactiveOwner],
      users: [mockLead, inactiveLead],
    });

    await user.click(screen.getByRole("button", { name: `Edit ${mockProduct.name}` }));

    // The deactivated owner still holds the slot: the select keeps the value
    // via one disabled retained option; active leads stay the only selectable
    // replacements.
    const select = screen.getByLabelText(/^reporter$/i);
    expect(select).toHaveValue(INACTIVE_LEAD_ID);
    expect(within(select).getAllByRole("option")).toHaveLength(2);
    const retained = within(select).getByRole("option", { name: "Bob L." });
    expect(retained).toHaveValue(INACTIVE_LEAD_ID);
    expect(retained).toBeDisabled();
    expect(within(select).getByRole("option", { name: "Alice L." })).toBeEnabled();
    const name = screen.getByLabelText(/product name/i);
    await user.clear(name);
    await user.type(name, "Renamed inactive-owned product");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(captured["admin.saveProject"]?.calls).toEqual([
      expect.objectContaining({
        id: PRODUCT_ID,
        name: "Renamed inactive-owned product",
        leadId: INACTIVE_LEAD_ID,
        archived: false,
      }),
    ]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows progress on the restored product only and sends once", async () => {
    const archived = { ...mockProduct, status: "archived" as const };
    const other = { ...secondProduct, status: "archived" as const };
    const user = userEvent.setup();
    const { captured } = renderTab({ products: [archived, other] });
    // The archive list is opened through the filter.
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by archive status" }),
      "archived",
    );
    captured["admin.saveProject"]?.mutationFn.mockReturnValue(new Promise(() => undefined));
    const restore = screen.getByRole("button", { name: `Restore from archive: ${archived.name}` });

    await user.dblClick(restore);

    await waitFor(() => {
      expect(restore).toHaveAttribute("aria-busy", "true");
    });
    const idle = screen.getByRole("button", { name: `Restore from archive: ${other.name}` });
    expect(idle).not.toHaveAttribute("aria-busy");
    expect(captured["admin.saveProject"]?.mutationFn).toHaveBeenCalledTimes(1);
  });

  it("restores an archived product with its unchanged inactive owner", async () => {
    const product = {
      ...mockProduct,
      status: "archived" as const,
      leadOwnerId: INACTIVE_LEAD_ID,
    };
    const user = userEvent.setup();
    const { captured } = renderTab({
      products: [product],
      users: [mockLead, inactiveLead],
    });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by archive status" }),
      "archived",
    );
    await user.click(screen.getByRole("button", { name: `Restore from archive: ${product.name}` }));
    await waitFor(() => {
      expect(captured["admin.saveProject"]?.calls).toHaveLength(1);
    });
    expect(captured["admin.saveProject"]?.calls[0]).toMatchObject({
      id: PRODUCT_ID,
      name: product.name,
      leadId: INACTIVE_LEAD_ID,
      archived: false,
    });
    expect(toast.error).not.toHaveBeenCalled();
  });
});

it("resets empty product filters", () => {
  renderTab({ products: [mockProduct], productFilter: "missing" });
  expect(screen.getByRole("button", { name: "Reset filters" })).toBeInTheDocument();
});

it("keeps the initial action for an empty product directory", () => {
  renderTab({ products: [] });
  expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
});

it("resets an empty archive to the whole product directory", () => {
  renderTab({ products: [mockProduct] });
  fireEvent.change(screen.getByRole("combobox", { name: "Filter by archive status" }), {
    target: { value: "archived" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
  expect(screen.getByRole("combobox", { name: "Filter by archive status" })).toHaveValue("all");
  expect(screen.getByRole("button", { name: `Edit ${mockProduct.name}` })).toBeInTheDocument();
});

it("shows a product name match before saving", () => {
  renderTab({ products: [mockProduct] });
  openAddAndPickLead();
  const field = screen.getByLabelText(/product name/i);
  fireEvent.change(field, { target: { value: `  ${mockProduct.name.toUpperCase()}  ` } });
  expect(screen.getByText("A product with this name already exists.")).toBeVisible();
  fireEvent.change(field, { target: { value: "Another name" } });
  expect(screen.queryByText("A product with this name already exists.")).toBeNull();
});

it("excludes the edited product but includes archived names", () => {
  renderTab({ products: [mockProduct, { ...secondProduct, status: "archived" }] });
  fireEvent.click(screen.getByRole("button", { name: `Edit ${mockProduct.name}` }));
  expect(screen.queryByText("A product with this name already exists.")).toBeNull();
  fireEvent.change(screen.getByLabelText(/product name/i), {
    target: { value: secondProduct.name },
  });
  expect(screen.getByText("A product with this name already exists.")).toBeVisible();
});

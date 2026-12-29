import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import { ProductsTab } from "../products-tab/products-tab";
import {
  LEAD_ID,
  mockLead,
  mockProduct,
  openAddAndPickLead,
  renderTab,
} from "./products-tab.fixtures";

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
vi.mock("./product-group-chips", () => ({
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

describe("ProductsTab — unresolved lead owner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renames a shared object without selecting one of its reporters", async () => {
    const user = userEvent.setup();
    const updatedAt = "2026-04-20T09:00:00.000Z";
    const shared = {
      ...mockProduct,
      updatedAt,
      leadOwnerId: "",
      assignedLeads: [
        { id: LEAD_ID, name: "Alice" },
        { id: "u-lead-2", name: "Carol" },
      ],
    };
    const { captured } = renderTab({ products: [shared], users: [mockLead] });
    await user.click(screen.getByRole("button", { name: "Edit Test Product" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Reporters: Alice, Carol")).toBeInTheDocument();
    expect(dialog.queryByRole("combobox")).not.toBeInTheDocument();
    await user.type(dialog.getByLabelText(/object name/i), " renamed");
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(captured["admin.saveProject"]?.calls[0]).toEqual({
        id: shared.id,
        name: "Test Product renamed",
        archived: false,
        keepLeads: true,
        expectedUpdatedAt: new Date(updatedAt),
      });
    });
  });

  it("keeps a vanished lead as a disabled unavailable option until the admin reselects", async () => {
    const replacementLead: AdminUserView = {
      ...mockLead,
      id: "u-lead-2",
      name: "Carol",
      lastName: "Carol",
    };
    const user = userEvent.setup();
    const { rerender, captured } = renderTab({
      products: [],
      users: [mockLead],
    });

    openAddAndPickLead();

    // A users refresh drops the picked lead while the draft keeps its id.
    rerender(<ProductsTab products={[]} users={[replacementLead]} productFilter={null} />);

    // The stale id stays the select's value via a disabled unavailable
    // option; Carol is a genuinely different, enabled choice.
    const select = screen.getByLabelText(/^reporter$/i);
    expect(select).toHaveValue(LEAD_ID);
    const staleOption = within(select).getByRole("option", {
      name: /unavailable/i,
    });
    expect(staleOption).toHaveValue(LEAD_ID);
    expect(staleOption).toBeDisabled();
    expect(within(select).getByRole("option", { name: "Carol L." })).toBeEnabled();

    // Save is still blocked instead of silently submitting Carol.
    await user.click(screen.getByRole("button", { name: "Add object" }));
    expect(captured["admin.saveProject"]?.calls).toHaveLength(0);
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/reporter/i));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(/object name/i)).toHaveValue("New Product");

    // A real user change picks Carol — the DOM value actually differs now.
    await user.selectOptions(select, replacementLead.id);
    await user.click(screen.getByRole("button", { name: "Add object" }));

    await waitFor(() => {
      expect(captured["admin.saveProject"]?.calls).toHaveLength(1);
    });
    expect(captured["admin.saveProject"]?.calls[0]).toMatchObject({
      name: "New Product",
      leadId: replacementLead.id,
      leadName: "Carol",
    });
  });

  it("blocks Restore with a toast when the product owner is missing from the users list", async () => {
    const orphanedArchived: AdminProductView = {
      ...mockProduct,
      status: "archived",
      leadOwnerId: "u-missing-owner",
    };
    const user = userEvent.setup();
    const { captured } = renderTab({
      products: [orphanedArchived],
      users: [mockLead],
    });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by archive status" }),
      "archived",
    );
    await user.click(
      screen.getByRole("button", { name: `Restore from archive: ${orphanedArchived.name}` }),
    );

    expect(captured["admin.saveProject"]?.calls).toHaveLength(0);
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/reporter/i));
  });
});

describe("ProductsTab — truthful empty states", () => {
  it.each([
    {
      name: "archived-only without a filter",
      products: [{ ...mockProduct, status: "archived" as const }],
      filter: null,
      search: "",
      expected: "No active objects yet.",
    },
    {
      name: "empty catalog without a filter",
      products: [],
      filter: null,
      search: "",
      expected: "No active objects yet.",
    },
    {
      name: "unmatched search",
      products: [mockProduct],
      filter: null,
      search: "missing",
      expected: "No objects match the search.",
    },
    {
      name: "empty catalog with search",
      products: [],
      filter: null,
      search: "missing",
      expected: "No objects match the search.",
    },
    {
      name: "unmatched product deep link",
      products: [mockProduct],
      filter: "missing",
      search: "",
      expected: "No objects match the search.",
    },
  ])("$name", async ({ products, filter, search, expected }) => {
    const user = userEvent.setup();
    renderTab({ products, productFilter: filter });
    if (search) await user.type(screen.getByTestId("products-local-search"), search);
    expect(screen.getByTestId("products-table")).toHaveTextContent(expected);
    if (products.some((product) => product.status === "archived")) {
      // The archive shows once the scope includes it.
      await user.selectOptions(
        screen.getByRole("combobox", { name: "Filter by archive status" }),
        "all",
      );
      expect(screen.getByRole("heading", { name: "Archived (1)" })).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: `Restore from archive: ${mockProduct.name}` }),
      ).toBeEnabled();
    }
    if (filter) expect(screen.getByText("Object from search not found")).toBeInTheDocument();
  });
});

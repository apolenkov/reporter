// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AdminProductView, AdminUserView } from "../model/admin-types/admin-types";
import { ActiveProductRow } from "./active-product-row";

vi.mock("./jobs-tab/product-group-chips", () => ({
  ProductGroupChips: () => <span data-testid="product-group-chips-stub" />,
}));

vi.mock("./stage-assignments/stage-assignment-editor", () => ({
  StageAssignmentEditor: () => <div data-testid="stage-assignment-editor-stub" />,
}));

const PRODUCT_ID = "product-1";
const LEAD_ID = "lead-1";

const product: AdminProductView = {
  id: PRODUCT_ID,
  name: "Test Product",
  leadOwnerId: LEAD_ID,
  stages: [],
  status: "active",
};

const groups = { group: undefined, isLoading: false, isError: false };

const owner: AdminUserView = {
  id: LEAD_ID,
  name: "Alice Lead",
  lastName: "Lead",
  firstName: "Alice",
  middleName: null,
  position: null,
  email: "alice@example.com",
  role: "lead",
  groupId: "group-1",
  department: "Engineering",
  isActive: true,
};

interface RenderRowOptions {
  readonly product?: AdminProductView;
  readonly isExpanded?: boolean;
  readonly isArchiving?: boolean;
  readonly assignedCount?: number;
  readonly countsError?: boolean;
  readonly countsLoading?: boolean;
  readonly onToggleExpand?: (id: string) => void;
  readonly onEdit?: (value: AdminProductView) => void;
  readonly onArchive?: (value: AdminProductView) => void;
}

function renderRow(options: RenderRowOptions = {}) {
  const item = options.product ?? product;
  const handlers = {
    onToggleExpand: options.onToggleExpand ?? vi.fn<(id: string) => void>(),
    onEdit: options.onEdit ?? vi.fn<(value: AdminProductView) => void>(),
    onArchive: options.onArchive ?? vi.fn<(value: AdminProductView) => void>(),
  };

  render(
    <ActiveProductRow
      product={item}
      owner={item.leadOwnerId === owner.id ? owner : undefined}
      groups={groups}
      assignedCount={options.assignedCount ?? 3}
      countsError={options.countsError ?? false}
      countsLoading={options.countsLoading ?? false}
      isExpanded={options.isExpanded ?? false}
      leads={[]}
      onToggleExpand={handlers.onToggleExpand}
      onEdit={handlers.onEdit}
      onArchive={handlers.onArchive}
      isArchiving={options.isArchiving ?? false}
    />,
  );

  return handlers;
}

async function openMenu() {
  await userEvent.click(screen.getByRole("button", { name: `More actions for ${product.name}` }));
}

describe("ActiveProductRow controls", () => {
  it("uses mobile touch targets for the row actions and menu item", async () => {
    renderRow();

    const expand = screen.getByRole("button", {
      name: `Expand stage assignments for ${product.name}`,
    });
    const edit = screen.getByRole("button", { name: `Edit ${product.name}` });
    const trigger = screen.getByRole("button", { name: `More actions for ${product.name}` });

    expect(expand).toHaveClass(
      "h-7",
      "w-7",
      "max-md:min-h-[var(--touch-target-min)]",
      "max-md:min-w-[var(--touch-target-min)]",
    );
    expect(edit).toHaveAttribute("data-size", "sm");
    expect(edit).toHaveClass("min-h-8", "max-md:min-h-(--touch-target-min)");
    expect(trigger).toHaveAttribute("data-size", "icon-sm");

    await openMenu();
    expect(screen.getByTestId(`archive-product-${PRODUCT_ID}`)).toHaveClass(
      "max-md:min-h-[var(--touch-target-min)]",
    );
  });

  it.each([
    [0, "No stages"],
    [1, "1 required stage"],
    [3, "3 required stages"],
    [7, "7 required stages"],
  ] as const)("counts %i required stages", (assignedCount, text) => {
    renderRow({ assignedCount });
    expect(screen.getByTestId("product-stage-count")).toHaveTextContent(text);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByTestId("product-stages-unassigned")).not.toBeInTheDocument();
    expect(screen.queryByText("All stages assigned")).not.toBeInTheDocument();
  });

  it("keeps shared reporters and a single editor on the phone", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const reporters = "Reporters: Lead A., Smith C.";
    const shared = {
      ...product,
      leadOwnerId: "",
      assignedLeads: [
        { id: LEAD_ID, name: "Lead Alice" },
        { id: "lead-2", name: "Smith Carol" },
      ],
    };
    try {
      renderRow({ product: shared });
      expect(screen.getByText(reporters).parentElement).toHaveClass("sr-only");
      expect(screen.getByTestId("product-stage-count")).toHaveTextContent("3 stages");
      expect(screen.queryByTestId("stage-assignment-editor-stub")).not.toBeInTheDocument();
      cleanup();

      renderRow({ product: shared, isExpanded: true });
      expect(screen.getByText(reporters).parentElement).not.toHaveClass("sr-only");
      expect(screen.getByTestId("product-stage-count")).toHaveTextContent("3 required stages");
      expect(screen.getByTestId("stage-assignment-editor-stub")).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("puts owner and stage metadata under the title and actions in their own cluster", () => {
    renderRow();

    const title = screen.getByText(product.name);
    const meta = screen.getByText("Lead A.");
    const action = screen.getByRole("button", { name: `Edit ${product.name}` });

    expect(title.parentElement).toContainElement(meta);
    // Narrow enough to stay beside the expand button on a 320px screen.
    expect(title.parentElement).toHaveAttribute("data-slot", "catalog-summary");
    expect(title.parentElement?.parentElement).toHaveClass("grow", "basis-32");
    expect(title.parentElement).not.toContainElement(action);
    expect(action.closest("div.flex-col")).toHaveClass("flex-col", "md:flex-row");
    expect(meta.parentElement).toHaveClass("flex-wrap");
  });

  it("preserves accessible names and expanded-state semantics", () => {
    const onToggleExpand = vi.fn<(id: string) => void>();
    const { rerender } = render(
      <ActiveProductRow
        product={product}
        owner={owner}
        groups={groups}
        assignedCount={3}
        countsError={false}
        countsLoading={false}
        isExpanded={false}
        leads={[]}
        onToggleExpand={onToggleExpand}
        onEdit={vi.fn()}
        onArchive={vi.fn()}
        isArchiving={false}
      />,
    );

    const expand = screen.getByRole("button", {
      name: `Expand stage assignments for ${product.name}`,
    });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    const panelId = expand.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    const panel = document.getElementById(panelId ?? "");
    expect(panel).toHaveAttribute("role", "region");
    expect(panel).toHaveAttribute("aria-labelledby", expand.id);
    expect(panel).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(expand);
    expect(onToggleExpand).toHaveBeenCalledWith(PRODUCT_ID);

    rerender(
      <ActiveProductRow
        product={product}
        owner={owner}
        groups={groups}
        assignedCount={3}
        countsError={false}
        countsLoading={false}
        isExpanded
        leads={[]}
        onToggleExpand={onToggleExpand}
        onEdit={vi.fn()}
        onArchive={vi.fn()}
        isArchiving={false}
      />,
    );

    const collapse = screen.getByRole("button", {
      name: `Collapse stage assignments for ${product.name}`,
    });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(collapse).toHaveAttribute("aria-controls", panelId);
    expect(panel).toHaveAttribute("aria-hidden", "false");
    expect(screen.getByRole("button", { name: `Edit ${product.name}` })).toBeEnabled();
  });

  it("keeps edit and archive handlers wired and blocks archive while saving", async () => {
    const onEdit = vi.fn<(value: AdminProductView) => void>();
    const onArchive = vi.fn<(value: AdminProductView) => void>();
    renderRow({ onEdit, onArchive });

    fireEvent.click(screen.getByRole("button", { name: `Edit ${product.name}` }));
    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "Archive" }));

    expect(onEdit).toHaveBeenCalledWith(product);
    expect(onArchive).toHaveBeenCalledWith(product, expect.any(HTMLButtonElement));

    cleanup();
    const savingArchive = vi.fn<(value: AdminProductView) => void>();
    renderRow({ isArchiving: true, onArchive: savingArchive });
    await openMenu();

    const disabledArchive = screen.getByTestId(`archive-product-${PRODUCT_ID}`);
    expect(disabledArchive).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(disabledArchive);
    expect(savingArchive).not.toHaveBeenCalled();
  });

  it("announces unavailable stage counts", () => {
    renderRow({ countsError: true });
    expect(screen.getByText("Stages unavailable")).toBeInTheDocument();
    expect(screen.queryByTestId("product-stage-count")).not.toBeInTheDocument();
    expect(screen.queryByTestId("product-stages-unassigned")).not.toBeInTheDocument();
  });

  it("hides the stage notice while counts are still loading", () => {
    renderRow({ countsLoading: true, assignedCount: 0, countsError: true });
    expect(screen.queryByTestId("product-stage-count")).not.toBeInTheDocument();
    expect(screen.queryByTestId("product-stages-unassigned")).not.toBeInTheDocument();
    expect(screen.queryByText("7 required stages")).not.toBeInTheDocument();
    expect(screen.queryByText("Stages unavailable")).not.toBeInTheDocument();
  });
});

import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";

import type { KanbanItem, Product, RiskEntry } from "../model/types";
import { ItemEditDialog } from "./item-edit-dialog";

const products: Product[] = [
  {
    id: "p1",
    name: "DevOps Tools",
    overallStatus: "on-track",
    stages: [
      {
        stageName: "Development",
        status: "on-track",
        ownership: "mine",
        assignee: "Test Lead",
      },
    ],
  },
];

const defaultA11yProps = {
  open: true,
  item: null,
  products,
  week: "current" as const,
  defaultProductId: "p1",
  onSave: vi.fn(),
} as const;

describe("ItemEditDialog — backdrop keyboard and click behavior", () => {
  it("Escape on the backdrop calls onCancel", () => {
    const onCancel = vi.fn();
    render(<ItemEditDialog {...defaultA11yProps} onCancel={onCancel} />);

    const backdrop = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    );
    expect(backdrop).not.toBeNull();
    if (!backdrop) throw new Error("backdrop not found");
    fireEvent.keyDown(backdrop, { key: "Escape" });

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Escape on the backdrop div calls e.preventDefault()", () => {
    const onCancel = vi.fn();
    render(<ItemEditDialog {...defaultA11yProps} onCancel={onCancel} />);

    const backdrop = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    );
    expect(backdrop).not.toBeNull();
    if (!backdrop) throw new Error("backdrop not found");

    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    const preventDefaultSpy = vi.spyOn(event, "preventDefault");
    backdrop.dispatchEvent(event);

    expect(preventDefaultSpy).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Cancel button calls onCancel", () => {
    const onCancel = vi.fn();
    render(<ItemEditDialog {...defaultA11yProps} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("clicking the inner dialog div does NOT call onCancel (stopPropagation guard)", () => {
    const onCancel = vi.fn();
    render(<ItemEditDialog {...defaultA11yProps} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("dialog"));

    expect(onCancel).not.toHaveBeenCalled();
  });

  it("clicking the backdrop div calls onCancel", () => {
    const onCancel = vi.fn();
    render(<ItemEditDialog {...defaultA11yProps} onCancel={onCancel} />);

    const backdrop = document.querySelector('[role="presentation"]');
    if (!backdrop) throw new Error("backdrop [role=presentation] not found");
    // Fire click directly on the backdrop element (not on a child).
    fireEvent.click(backdrop);

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("focuses the item-text textarea when the dialog opens", () => {
    render(<ItemEditDialog {...defaultA11yProps} onCancel={vi.fn()} />);

    const textarea = document.getElementById("item-text");
    expect(document.activeElement).toBe(textarea);
  });

  it("Escape fired on textarea still calls onCancel (event bubbles to backdrop onKeyDown)", () => {
    const onCancel = vi.fn();
    render(<ItemEditDialog {...defaultA11yProps} onCancel={onCancel} />);

    const textarea = document.getElementById("item-text");
    expect(textarea).not.toBeNull();
    if (!textarea) throw new Error("textarea not found");
    fireEvent.keyDown(textarea, { key: "Escape" });

    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

// A cross-stage item may reference a product outside the lead's owned list.
describe("ItemEditDialog — cross-stage product preservation", () => {
  it("keeps the original product on save when its id is outside the stage-owned list", () => {
    const onSave = vi.fn();
    const crossStageItem: KanbanItem = {
      id: "item-cross",
      parent: { kind: "product", id: "p-foreign" },
      productId: "p-foreign",
      productName: "Payments Gateway",
      activityId: null,
      // A cross-stage row already carries a stage, so it remains saveable even
      // when the lead owns nothing on p-foreign.
      stageNames: ["Integration"],
      text: "Integrate payment provider",
      status: "in-progress",
      author: "Test Lead",
    };

    render(
      <ItemEditDialog
        open={true}
        item={crossStageItem}
        products={products}
        week="current"
        stagesForProduct={(productId) =>
          productId === "p1" ? ["Development", "Testing"] : []
        }
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Save item/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      productId: "p-foreign",
      productName: "Payments Gateway",
    });
  });
});

// Stage options are scoped to the author's owned stages. A single owned stage
// is locked, product changes re-scope the options, and Save is disabled when
// the selected product has no owned stage.
describe("ItemEditDialog — stage-ownership scoping", () => {
  it("visibly pre-selects and locks a single owned stage (no checkbox to deselect)", () => {
    render(
      <ItemEditDialog
        open
        item={null}
        products={products}
        week="current"
        defaultProductId="p1"
        stagesForProduct={() => ["Development"]}
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    const lockedPill = screen.getByText("Applied automatically").parentElement;
    expect(lockedPill).toHaveTextContent("Development");
    // Locked: no checkbox exists, so the single stage cannot be deselected.
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save item/i }),
    ).not.toBeDisabled();
  });

  it("re-scopes the stage options when the product changes", () => {
    const twoProducts: Product[] = [
      { id: "p1", name: "CRM", overallStatus: "on-track", stages: [] },
      { id: "p2", name: "Billing", overallStatus: "on-track", stages: [] },
    ];
    render(
      <ItemEditDialog
        open
        item={null}
        products={twoProducts}
        week="current"
        defaultProductId="p1"
        stagesForProduct={(id) =>
          id === "p1" ? ["Development", "Testing"] : ["Analysis"]
        }
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: "Testing" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Product/i), {
      target: { value: "product:p2" },
    });

    expect(screen.queryByRole("checkbox", { name: "Testing" })).toBeNull();
    expect(screen.getByText("Analysis")).toBeInTheDocument();
  });

  it("clears only the old parent's stage error and validates the selected parent on save", () => {
    const onSave = vi.fn();
    const twoProducts: Product[] = [
      { id: "p1", name: "CRM", overallStatus: "on-track", stages: [] },
      { id: "p2", name: "Billing", overallStatus: "on-track", stages: [] },
    ];
    render(
      <ItemEditDialog
        open
        item={null}
        products={twoProducts}
        week="current"
        defaultProductId="p1"
        stagesForProduct={(id) =>
          id === "p1" ? ["Development", "Testing"] : ["Analysis"]
        }
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );

    const save = screen.getByRole("button", { name: "Save item" });
    fireEvent.click(save);
    expect(screen.getByText("Select at least one stage.")).toBeInTheDocument();
    expect(screen.getByText("Description is required")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Product"), {
      target: { value: "product:p2" },
    });
    expect(
      screen.queryByText("Select at least one stage."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Description is required")).toBeInTheDocument();
    expect(screen.getByText("Applied automatically")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: /Description/ }), {
      target: { value: "Ship billing changes" },
    });
    fireEvent.change(screen.getByLabelText("Product"), {
      target: { value: "product:p1" },
    });
    fireEvent.click(save);
    expect(screen.getByText("Select at least one stage.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Product"), {
      target: { value: "product:p2" },
    });
    expect(
      screen.queryByText("Select at least one stage."),
    ).not.toBeInTheDocument();
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      text: "Ship billing changes",
      productId: "p2",
      stageNames: ["Analysis"],
    });
  });

  const foreignItem: KanbanItem = {
    id: "i-foreign",
    parent: { kind: "product", id: "p-foreign" },
    productId: "p-foreign",
    productName: "Payments Gateway",
    activityId: null,
    text: "Legacy cross item",
    status: "in-progress",
    author: "Test Lead",
    stageNames: [],
  };

  it("disables Save and shows contact-admin on a zero-owned-stage product", () => {
    render(
      <ItemEditDialog
        open
        item={foreignItem}
        products={products}
        week="current"
        stagesForProduct={() => []}
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    expect(screen.getByRole("button", { name: /Save item/i })).toBeDisabled();
    expect(
      screen.getByText(
        /no stages assigned on Payments Gateway — contact admin/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Select at least one stage/i),
    ).not.toBeInTheDocument();
  });

  it("makes the keyboard save shortcut a no-op on a zero-owned-stage product", () => {
    const onSave = vi.fn();
    render(
      <ItemEditDialog
        open
        item={foreignItem}
        products={products}
        week="current"
        stagesForProduct={() => []}
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    const backdrop = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    );
    if (!backdrop) throw new Error("backdrop not found");
    fireEvent.keyDown(backdrop, { key: "Enter", ctrlKey: true });

    expect(onSave).not.toHaveBeenCalled();
  });
});

// An item must carry a concrete stage when the product has owned stages.
describe("ItemEditDialog — require a stage", () => {
  it("blocks save with no stage on a multi-stage product", () => {
    const onSave = vi.fn();
    render(
      <ItemEditDialog
        open
        item={null}
        products={products}
        week="current"
        defaultProductId="p1"
        stagesForProduct={() => ["Development", "Testing"]}
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );
    // Create starts with no stage selected, so no deselection is needed.
    fireEvent.change(screen.getByLabelText(/Description \*/i), {
      target: { value: "An item without a stage" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save item/i }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Select at least one stage/i)).toBeInTheDocument();
  });

  it("auto-applies a single owned stage so save succeeds", () => {
    const onSave = vi.fn();
    render(
      <ItemEditDialog
        open
        item={null}
        products={products}
        week="current"
        defaultProductId="p1"
        stagesForProduct={() => ["Development"]}
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Description \*/i), {
      target: { value: "Single-stage item" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save item/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    // The auto-applied "Dev" stage is persisted as canonical "Development".
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      stageNames: ["Development"],
    });
  });

  it("saves when at least one stage is selected on a multi-stage product", () => {
    const onSave = vi.fn();
    render(
      <ItemEditDialog
        open
        item={null}
        products={products}
        week="current"
        defaultProductId="p1"
        stagesForProduct={() => ["Development", "Testing"]}
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Testing" }));
    fireEvent.change(screen.getByLabelText(/Description \*/i), {
      target: { value: "Item on Testing only" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save item/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      stageNames: ["Testing"],
    });
  });
});

describe("ItemEditDialog — activity parenting", () => {
  const productsWithStages: Product[] = [
    { id: "p1", name: "DevOps Tools", overallStatus: "on-track", stages: [] },
  ];
  const activities = [{ id: "act1", name: "Jira triage duty" }];

  it("hides the stage step and saves an activity-parented item with no stage", () => {
    const onSave = vi.fn();
    render(
      <ItemEditDialog
        open
        item={null}
        products={productsWithStages}
        activities={activities}
        week="current"
        defaultProductId="p1"
        stagesForProduct={() => ["Development", "Testing"]}
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    // A product parent shows the stage step.
    expect(screen.getByText(/^Stage(?: \*)?$/i)).toBeInTheDocument();

    // Switch the parent to the activity — the stage step disappears.
    fireEvent.change(screen.getByLabelText("Parent"), {
      target: { value: "activity:act1" },
    });
    expect(screen.queryByText(/^Stage(?: \*)?$/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/Description \*/i), {
      target: { value: "Triaged 12 tickets" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save item/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0]?.[0] as KanbanItem;
    expect(saved.activityId).toBe("act1");
    expect(saved.parent).toEqual({ kind: "activity", id: "act1" });
    expect(saved.productId).toBeNull();
    expect(saved.stageNames).toEqual([]);
    expect(saved.text).toBe("Triaged 12 tickets");
  });
});

describe("ItemEditDialog — status lock and blocker routing", () => {
  const coveredItem: KanbanItem = {
    id: "i1",
    parent: { kind: "product", id: "p1" },
    productId: "p1",
    productName: "DevOps Tools",
    activityId: null,
    stageNames: ["Development"],
    status: "in-progress",
    text: "wip",
    author: "You",
  };
  const coveringRisk: RiskEntry = {
    id: "r1",
    productId: "p1",
    productName: "DevOps Tools",
    stageNames: ["Development"],
    severity: "blocked",
    text: "A real covering blocker",
    impact: "impact",
    mitigation: "mitigation",
  };

  it("shows the in-dialog locked message and hides the status chips for a covered item", () => {
    render(
      <ItemEditDialog
        open
        item={coveredItem}
        products={products}
        week="current"
        risks={[coveringRisk]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/Status is set by the covering risk\/blocker/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /In Progress/i }),
    ).not.toBeInTheDocument();
  });

  it("offers all progress states for current work", () => {
    render(
      <ItemEditDialog
        open
        item={{ ...coveredItem, id: "i4" }}
        products={products}
        week="current"
        risks={[]}
        stagesForProduct={() => ["Development"]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const status = screen.getByText("Status").parentElement;
    expect(status).not.toBeNull();
    if (!status) throw new Error("status controls not found");
    expect(
      within(status)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Not started", "In progress", "Paused", "Postponed", "Done"]);
  });

  it("offers all progress states for next-week work", () => {
    render(
      <ItemEditDialog
        open
        item={{ ...coveredItem, id: "i5", status: "planned" }}
        products={products}
        week="next"
        risks={[]}
        stagesForProduct={() => ["Development"]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const status = screen.getByText("Status").parentElement;
    if (!status) throw new Error("status controls not found");
    expect(
      within(status)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Planned", "In progress", "Paused", "Postponed", "Done"]);
  });

  it.each([
    { week: "next", status: "in-progress", label: /In Progress/i },
    { week: "next", status: "paused", label: /Paused/i },
    { week: "next", status: "completed", label: /Done/i },
    { week: "current", status: "postponed", label: /Postponed/i },
  ] as const)(
    "shows and preserves $status after placement in $week",
    ({ week, status, label }) => {
      const onSave = vi.fn();
      const pausedReason = status === "paused" ? "Waiting for input" : null;
      render(
        <ItemEditDialog
          open
          item={{ ...coveredItem, status, pausedReason }}
          products={products}
          week={week}
          risks={[]}
          stagesForProduct={() => ["Development"]}
          onSave={onSave}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.getByRole("button", { name: label })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      fireEvent.change(screen.getByLabelText(/Description \*/i), {
        target: { value: "Updated work description" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Save item/i }));

      expect(onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          id: coveredItem.id,
          text: "Updated work description",
          status,
          pausedReason,
        }),
      );
    },
  );
});

describe("ItemEditDialog — activity-lane + Add preselects the activity", () => {
  const activities = [{ id: "act-1", name: "Jira triage duty" }];

  it("opens create mode with the seed activity as parent and no stage step", () => {
    render(
      <ItemEditDialog
        open={true}
        item={null}
        products={products}
        activities={activities}
        week="current"
        defaultProductId="p1"
        defaultActivityId="act-1"
        stagesForProduct={() => ["Development", "Testing"] as const}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    // An explicit activity seed takes precedence over the product seed.
    const parentSelect = screen.getByLabelText<HTMLSelectElement>("Parent");
    expect(parentSelect.value).toBe("activity:act-1");
    // An activity parent owns no SDLC stage — the stage step is hidden.
    expect(screen.queryByText(/^Stage(?: \*)?$/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Jira triage duty/ }),
    ).toBeInTheDocument();
  });
});

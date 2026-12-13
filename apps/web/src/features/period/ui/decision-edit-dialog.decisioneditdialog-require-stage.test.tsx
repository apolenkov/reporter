// Typed text survives autosave-driven parent renders with a new stages ref;
// the ref is not form state. Also covers backdrop Escape and autofocus a11y.

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { type DecisionEntry, type Product } from "../../report-sections";
import { DecisionEditDialog } from "./decision-edit-dialog";

const products: Product[] = [
  {
    id: "p1",
    name: "CRM",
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

// Decision must carry a concrete stage when the lead owns stages.
describe("DecisionEditDialog — require a stage", () => {
  it("blocks save with no stage when stages are available", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );
    // Create starts with no stage selected — gap needs no deselection step.
    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "A decision without a stage" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Some impact" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save decision/i }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Select at least one stage/i)).toBeInTheDocument();
  });

  it("auto-applies a single owned stage so save succeeds", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Development"]}
        products={products}
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );
    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Single-stage decision" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Some impact" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save decision/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    // A single canonical owned stage is applied automatically.
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      stageNames: ["Development"],
    });
  });
});

// Product switch re-scopes stages and clears prior selection (never all-owned).
describe("DecisionEditDialog — product switch re-scopes + clears stages", () => {
  const twoProducts: Product[] = [
    {
      id: "p1",
      name: "CRM",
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
    {
      id: "p2",
      name: "ERP",
      overallStatus: "on-track",
      stages: [
        {
          stageName: "Analysis",
          status: "on-track",
          ownership: "mine",
          assignee: "Test Lead",
        },
      ],
    },
  ];
  const stagesByProduct = (productId: string) =>
    productId === "p1" ? ["Planning", "Development"] : ["Analysis", "Design"];

  it("clears the selection and shows the new product's stages on switch", () => {
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={stagesByProduct}
        products={twoProducts}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );
    // Pick a stage on the first product.
    fireEvent.click(screen.getByRole("checkbox", { name: "Planning" }));
    expect(screen.getByRole("checkbox", { name: "Planning" })).toBeChecked();

    // Switch product → options re-scope to p2 and nothing stays checked.
    fireEvent.change(screen.getByLabelText(/^Product/i), {
      target: { value: "product:p2" },
    });
    expect(screen.queryByRole("checkbox", { name: "Planning" })).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: "Analysis" }),
    ).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Design" })).not.toBeChecked();
  });
});

// Single owned stage locks; zero-owned-stage product dead-ends Save.
describe("DecisionEditDialog — stage-ownership scoping", () => {
  it("visibly pre-selects and locks a single owned stage (no checkbox to deselect)", () => {
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Development"]}
        products={products}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    const lockedPill = screen.getByText("Applied automatically").parentElement;
    expect(lockedPill).toHaveTextContent("Development");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save decision/i }),
    ).not.toBeDisabled();
  });

  const foreignDecision: DecisionEntry = {
    id: "d-foreign",
    productId: "p-foreign",
    productName: "Payments Gateway",
    text: "Legacy cross decision",
    owner: "Test Lead",
    impact: "Some impact",
    deadline: null,
    stageNames: [],
  };

  it("disables Save and shows contact-admin on a zero-owned-stage product", () => {
    render(
      <DecisionEditDialog
        open
        decision={foreignDecision}
        defaultOwner="Test Lead"
        stagesForProduct={() => []}
        products={products}
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Save decision/i }),
    ).toBeDisabled();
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
      <DecisionEditDialog
        open
        decision={foreignDecision}
        defaultOwner="Test Lead"
        stagesForProduct={() => []}
        products={products}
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

// Activity parent hides the stage step and saves an activity-parented payload.
describe("DecisionEditDialog — activity parenting", () => {
  const activities = [{ id: "act1", name: "Jira triage duty" }];

  it("clears stale stage validation when switching through an activity to a single-stage product", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={(id) =>
          id === "p1" ? ["Planning", "Development"] : ["Analysis"]
        }
        products={[
          ...products,
          ...products.map((product) => ({ ...product, id: "p2", name: "ERP" })),
        ]}
        activities={activities}
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Approve the plan" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Unblocks rollout" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("group", { name: "Stage" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByText("Select at least one stage.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Parent"), {
      target: { value: "activity:act1" },
    });
    expect(
      screen.queryByRole("group", { name: "Stage" }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Parent"), {
      target: { value: "product:p2" },
    });

    expect(
      screen.getByText("Applied automatically").parentElement,
    ).toHaveTextContent("Analysis");
    expect(screen.getByRole("group", { name: "Stage" })).toHaveAttribute(
      "aria-invalid",
      "false",
    );
    expect(
      screen.queryByText("Select at least one stage."),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      productId: "p2",
      stageNames: ["Analysis"],
    });
  });

  it("hides the stage step and saves an activity-parented decision with no stage", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        activities={activities}
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    // A product parent shows the stage step (its checkboxes).
    expect(
      screen.getByRole("checkbox", { name: "Planning" }),
    ).toBeInTheDocument();

    // Switch the parent to the activity — the stage step disappears.
    fireEvent.change(screen.getByLabelText("Parent"), {
      target: { value: "activity:act1" },
    });
    expect(screen.queryByRole("checkbox", { name: "Planning" })).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Escalate triage backlog" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Backlog cleared next sprint" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save decision/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0]?.[0] as DecisionEntry;
    expect(saved.activityId).toBe("act1");
    expect(saved.productId).toBe("");
    expect(saved.stageNames).toEqual([]);
    expect(saved.activityName).toBe("Jira triage duty");
    expect(saved.text).toBe("Escalate triage backlog");
  });
});

// A stale requested product must stay unresolved — never rebind to another
// catalog entry — and the dialog must refuse to save against a ghost parent.
describe("DecisionEditDialog — create parent seeding", () => {
  it("leaves the parent unresolved and blocks save when the requested product id is stale", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Development"]}
        products={products}
        activities={[{ id: "act1", name: "Jira triage duty" }]}
        defaultProductId="stale-id"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    const parentSelect = screen.getByLabelText("Parent");
    expect(parentSelect).toHaveValue("unresolved:");

    // Valid prose plus an auto-applied stage still cannot save a ghost parent.
    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Approve the plan" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Unblocks rollout" },
    });
    const saveButton = screen.getByRole("button", { name: /Save decision/i });
    expect(saveButton).toBeDisabled();
    const backdrop = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    );
    if (!backdrop) throw new Error("backdrop not found");
    fireEvent.keyDown(backdrop, { key: "Enter", ctrlKey: true });
    fireEvent.click(saveButton);

    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("DecisionEditDialog deadline warning", () => {
  it("warns when the deadline is in the past", () => {
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        products={products}
        defaultProductId="p1"
        stagesForProduct={() => ["Development"]}
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );
    expect(screen.queryByText("Deadline is in the past.")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Deadline/), {
      target: { value: "2000-01-01" },
    });
    expect(screen.getByText("Deadline is in the past.")).toBeInTheDocument();
  });
});

describe("DecisionEditDialog — discard guard on non-text fields", () => {
  const twoProducts: Product[] = [
    ...products,
    { id: "p2", name: "ERP", overallStatus: "on-track", stages: [] },
  ];
  const stagesByProduct = (productId: string) =>
    productId === "p1" ? ["Planning", "Development"] : ["Analysis"];

  function renderDialog(onCancel = vi.fn()) {
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={stagesByProduct}
        products={twoProducts}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={onCancel}
      />,
    );
    return onCancel;
  }

  it("asks before discarding when only a stage changed", () => {
    const onCancel = renderDialog();
    fireEvent.click(screen.getByRole("checkbox", { name: "Planning" }));
    fireEvent.keyDown(screen.getByLabelText(/^Decision \*/i), {
      key: "Escape",
    });
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Discard changes?",
    );
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("asks before discarding when only the product changed", () => {
    const onCancel = renderDialog();
    fireEvent.change(screen.getByLabelText(/^Product/i), {
      target: { value: "product:p2" },
    });
    fireEvent.keyDown(screen.getByLabelText(/^Decision \*/i), {
      key: "Escape",
    });
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Discard changes?",
    );
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("disables save button and indicates pending state when isPending is true", () => {
    render(
      <DecisionEditDialog
        open={true}
        isPending={true}
        decision={null}
        products={products}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const saveButton = screen.getByRole("button", { name: "Saving…" });
    expect(saveButton).toBeDisabled();
    expect(saveButton).toHaveAttribute("aria-busy", "true");
  });
});

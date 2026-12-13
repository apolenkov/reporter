// Typed text survives autosave-driven parent renders with a new stages ref;
// the ref is not form state. Also covers backdrop Escape and autofocus a11y.

import { fireEvent, render, screen } from "@testing-library/react";
import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import {
  createDraftStageMemory,
  DraftStageMemoryProvider,
  type Product,
} from "../../report-sections";
import { DecisionEditDialog } from "./decision-edit-dialog";
import { collectDecisionErrors } from "./decision-edit-dialog-helpers";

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

describe("DecisionEditDialog prose limits", () => {
  it("pre-selects the stage remembered by the open draft", () => {
    const multiStageProduct: Product = {
      id: "p-multi-decision",
      name: "Payments",
      overallStatus: "on-track",
      stages: [
        {
          stageName: "Development",
          status: "on-track",
          ownership: "mine",
          assignee: "Test Lead",
        },
        {
          stageName: "Testing",
          status: "on-track",
          ownership: "mine",
          assignee: "Test Lead",
        },
      ],
    };
    const memory = createDraftStageMemory();
    const recordId = "saved-decision";
    memory.stageChangedSelections([
      { recordId, productId: multiStageProduct.id, stageNames: ["Testing"] },
    ]);
    memory.confirmPersisted({
      items: [],
      risks: [],
      decisions: [
        {
          id: recordId,
          productId: multiStageProduct.id,
          stageNames: ["Testing"],
        },
      ],
    });

    render(
      <DraftStageMemoryProvider memory={memory}>
        <DecisionEditDialog
          open
          decision={null}
          defaultOwner="Test Lead"
          products={[multiStageProduct]}
          defaultProductId={multiStageProduct.id}
          stagesForProduct={() => ["Development", "Testing"]}
          onSave={vi.fn()}
          onCancel={() => undefined}
        />
      </DraftStageMemoryProvider>,
    );

    expect(screen.getByRole("checkbox", { name: "Testing" })).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Development" }),
    ).not.toBeChecked();
  });

  it.each(["text", "impact"] as const)(
    "validates the shared boundary for %s",
    (field) => {
      const base = {
        text: "Valid decision",
        impact: "Valid impact",
        availableStages: [] as string[],
        effectiveStageNames: [] as string[],
      };
      for (const [value, expected] of [
        ["", "required"],
        [" ".repeat(3), "required"],
        ["A", undefined],
        ["A".repeat(SAFE_TEXT_MAX_LENGTH), undefined],
        ["A".repeat(SAFE_TEXT_MAX_LENGTH + 1), "characters"],
      ] as const) {
        const errors = collectDecisionErrors({ ...base, [field]: value });
        if (expected === undefined) expect(errors[field]).toBeUndefined();
        else expect(errors[field]).toContain(expected);
      }
    },
  );

  it("keeps and focuses over-limit pasted impact without saving", () => {
    const onSave = vi.fn();
    const overLimit = `${"I".repeat(SAFE_TEXT_MAX_LENGTH)} `;
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        products={products}
        defaultProductId="p1"
        stagesForProduct={() => ["Development"]}
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Approve the plan" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: overLimit },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));

    expect(screen.getByLabelText(/^Impact \*/i)).toHaveValue(overLimit);
    expect(screen.getByLabelText(/^Impact \*/i)).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Impact must be ${SAFE_TEXT_MAX_LENGTH} characters or fewer.`,
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("retains invisible-only impact with an associated error and does not save", () => {
    const onSave = vi.fn();
    const invisibleOnly = "\u200C\u200D";
    render(
      <DecisionEditDialog
        open
        decision={null}
        defaultOwner="Test Lead"
        products={products}
        defaultProductId="p1"
        stagesForProduct={() => ["Development"]}
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Approve the plan" },
    });
    const impact = screen.getByLabelText(/^Impact \*/i);
    fireEvent.change(impact, { target: { value: invisibleOnly } });
    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));

    expect(impact).toHaveValue(invisibleOnly);
    expect(impact).toHaveAttribute("aria-invalid", "true");
    expect(impact).toHaveAccessibleDescription(
      `2 / ${SAFE_TEXT_MAX_LENGTH} characters Impact must contain visible text.`,
    );
    expect(impact).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("DecisionEditDialog — form-race regression", () => {
  it("preserves typed text when parent re-renders with a new stagesForProduct ref", () => {
    const stagesV1 = ["Planning", "Development"] as const;

    const { rerender } = render(
      <DecisionEditDialog
        open={true}
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => stagesV1}
        products={products}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    const textField = screen.getByLabelText(/^Decision \*/i);
    fireEvent.change(textField, {
      target: { value: "user typed this — must survive" },
    });
    expect(textField).toHaveValue("user typed this — must survive");

    // Simulate autosave parent re-render: new array reference, same values.
    const stagesV2 = ["Planning", "Development"] as const;
    rerender(
      <DecisionEditDialog
        open={true}
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => stagesV2}
        products={products}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    // A new availableStages reference must not wipe the field via useEffect.
    expect(textField).toHaveValue("user typed this — must survive");
  });

  it("saves text + impact; owner is auto-set to the author with no owner field", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open={true}
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    // Owner is no longer a field — it is auto-set to the author (defaultOwner).
    expect(document.getElementById("dec-owner")).toBeNull();
    expect(screen.queryByLabelText(/^Owner/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Approve Q3 hiring plan" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Unblocks team expansion" },
    });
    // Multi-stage product requires an explicit stage pick.
    fireEvent.click(screen.getByRole("checkbox", { name: "Planning" }));
    fireEvent.click(screen.getByRole("button", { name: /Save decision/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      text: "Approve Q3 hiring plan",
      impact: "Unblocks team expansion",
      // Persisted from defaultOwner even though there is no input for it.
      owner: "Test Lead",
    });
  });

  it("saves selected stageNames with the decision payload", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open={true}
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "Approve Q3 hiring plan" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Unblocks team expansion" },
    });
    // Nothing pre-selected; clicking "Planning" selects exactly that stage.
    fireEvent.click(screen.getByRole("checkbox", { name: "Planning" }));
    fireEvent.click(screen.getByRole("button", { name: /Save decision/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      text: "Approve Q3 hiring plan",
      stageNames: ["Planning"],
    });
  });

  it("restores existing stageNames when editing a decision", () => {
    render(
      <DecisionEditDialog
        open={true}
        decision={{
          id: "decision-1",
          productId: "p1",
          productName: "CRM",
          text: "Approve release gate",
          owner: "Test Lead",
          impact: "Unblocks production rollout",
          deadline: null,
          stageNames: ["Development"],
        }}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: "Planning" }),
    ).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Development" })).toBeChecked();
  });

  it("editing preserves the decision's existing owner, not defaultOwner", () => {
    const onSave = vi.fn();
    render(
      <DecisionEditDialog
        open
        decision={{
          id: "decision-1",
          productId: "p1",
          productName: "CRM",
          text: "Approve release gate",
          owner: "Original Owner",
          impact: "Unblocks production rollout",
          deadline: null,
          stageNames: ["Development"],
        }}
        defaultOwner="Different Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Save decision/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    // owner comes from the decision, not the (different) defaultOwner prop.
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      owner: "Original Owner",
    });
  });
});

const defaultProps = {
  open: true,
  decision: null,
  defaultOwner: "Test Lead",
  stagesForProduct: () => ["Planning", "Development"] as readonly string[],
  products,
  defaultProductId: "p1",
  onSave: vi.fn(),
} as const;

describe("DecisionEditDialog — a11y (backdrop onKeyDown + click behavior)", () => {
  it("Escape on the backdrop div calls onCancel (noStaticElementInteractions justification)", () => {
    const onCancel = vi.fn();
    render(<DecisionEditDialog {...defaultProps} onCancel={onCancel} />);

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
    render(<DecisionEditDialog {...defaultProps} onCancel={onCancel} />);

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
  });

  it("Cancel button click calls onCancel (keyboard-closable alternative justification)", () => {
    const onCancel = vi.fn();
    render(<DecisionEditDialog {...defaultProps} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Escape fired on the inner dialog div still calls onCancel (event bubbles to backdrop)", () => {
    const onCancel = vi.fn();
    render(<DecisionEditDialog {...defaultProps} onCancel={onCancel} />);

    const dialogDiv = screen.getByRole("dialog");
    fireEvent.keyDown(dialogDiv, { key: "Escape" });

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("clicking the inner dialog div does NOT call onCancel (stopPropagation guard)", () => {
    const onCancel = vi.fn();
    render(<DecisionEditDialog {...defaultProps} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("dialog"));

    expect(onCancel).not.toHaveBeenCalled();
  });

  it("clicking the backdrop div calls onCancel", () => {
    const onCancel = vi.fn();
    render(<DecisionEditDialog {...defaultProps} onCancel={onCancel} />);

    const backdrop = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    );
    expect(backdrop).not.toBeNull();
    if (!backdrop) throw new Error("backdrop not found");
    // Fire click directly on the backdrop element (not on a child).
    fireEvent.click(backdrop);

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("dec-text textarea receives document focus on mount (initial modal focus)", () => {
    render(<DecisionEditDialog {...defaultProps} onCancel={vi.fn()} />);

    const textarea = document.getElementById("dec-text");
    expect(document.activeElement).toBe(textarea);
  });
});

// Closed shell returns null and remounts fresh — cancelled draft must not leak.
describe("DecisionEditDialog — reopen renders fresh state", () => {
  it("does not leak typed text from a cancelled create into the next open", () => {
    const { rerender } = render(
      <DecisionEditDialog
        open={true}
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^Decision \*/i), {
      target: { value: "draft that should be discarded" },
    });
    expect(screen.getByLabelText(/^Decision \*/i)).toHaveValue(
      "draft that should be discarded",
    );

    // Cancel = close → the shell unmounts the content.
    rerender(
      <DecisionEditDialog
        open={false}
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );
    expect(screen.queryByLabelText(/^Decision \*/i)).not.toBeInTheDocument();

    // Reopen → fresh mount, empty field.
    rerender(
      <DecisionEditDialog
        open={true}
        decision={null}
        defaultOwner="Test Lead"
        stagesForProduct={() => ["Planning", "Development"]}
        products={products}
        defaultProductId="p1"
        onSave={vi.fn()}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByLabelText(/^Decision \*/i)).toHaveValue("");
  });
});

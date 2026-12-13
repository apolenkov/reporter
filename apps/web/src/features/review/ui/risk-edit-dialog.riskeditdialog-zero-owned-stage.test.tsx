// Stage selection is required for a product parent (empty = validation error);
// options come from the lead's StageAssignment rows via stagesForProduct.

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Product, RiskEntry } from "../../report-sections";
import { RiskEditDialog } from "./risk-edit-dialog";

const products: Product[] = [
  {
    id: "p1",
    name: "CRM",
    overallStatus: "on-track",
    stages: [],
  },
];

// Zero owned stages plus no stage on the row is a dead end: nothing is
// pickable, so Save is disabled and contact-admin replaces the unsatisfiable
// required-stage error. A row that already carries stageNames stays saveable.
describe("RiskEditDialog — zero-owned-stage guard", () => {
  it("disables Save and shows contact-admin (never the required-stage error) on a stage-less product", () => {
    render(
      <RiskEditDialog
        open
        risk={null}
        products={products}
        onSave={vi.fn()}
        onCancel={() => undefined}
        defaultProductId="p1"
        stagesForProduct={() => []}
      />,
    );

    expect(screen.getByRole("button", { name: /Save risk/i })).toBeDisabled();
    expect(
      screen.getByText(/no stages assigned — contact admin/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Select at least one stage/i),
    ).not.toBeInTheDocument();
  });

  it("does NOT call onSave when the disabled-Save state is bypassed via Ctrl+Enter on a stage-less product", () => {
    const onSave = vi.fn();
    render(
      <RiskEditDialog
        open
        risk={null}
        products={products}
        onSave={onSave}
        onCancel={() => undefined}
        defaultProductId="p1"
        stagesForProduct={() => []}
      />,
    );

    // Fill the prose fields so only the stage guard can block the save.
    fireEvent.change(screen.getByLabelText(/^Risk \*/i), {
      target: { value: "Vendor delay" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Slips Q3" },
    });
    fireEvent.change(screen.getByLabelText(/^Mitigation \*/i), {
      target: { value: "Escalate" },
    });

    const backdrop = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    );
    if (!backdrop) throw new Error("backdrop not found");
    fireEvent.keyDown(backdrop, { key: "Enter", ctrlKey: true });

    // The keyboard shortcut routes through handleSave, which early-returns on
    // the dead-end guard — no empty stageNames payload escapes.
    expect(onSave).not.toHaveBeenCalled();
    expect(
      screen.getByText(/no stages assigned — contact admin/i),
    ).toBeInTheDocument();
  });

  it("still saves on a one-owned-stage product (single stage auto-applies)", () => {
    const onSave = vi.fn();
    render(
      <RiskEditDialog
        open
        risk={null}
        products={products}
        onSave={onSave}
        onCancel={() => undefined}
        defaultProductId="p1"
        stagesForProduct={() => ["Dev"]}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Save risk/i }),
    ).not.toBeDisabled();

    fireEvent.change(screen.getByLabelText(/^Risk \*/i), {
      target: { value: "Vendor delay" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Slips Q3" },
    });
    fireEvent.change(screen.getByLabelText(/^Mitigation \*/i), {
      target: { value: "Escalate" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save risk/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("keeps Save enabled for a cross-stage edit that already carries stageNames (product returns [])", () => {
    const onSave = vi.fn();
    const crossStageRisk: RiskEntry = {
      id: "r-cross",
      productId: "p-foreign",
      productName: "Payments Gateway",
      stageNames: ["Integration"],
      severity: "at-risk",
      text: "Gateway certification slips",
      impact: "Payments blocked",
      mitigation: "Escalate to vendor",
    };

    render(
      <RiskEditDialog
        open
        risk={crossStageRisk}
        products={products}
        onSave={onSave}
        onCancel={() => undefined}
        stagesForProduct={(productId) => (productId === "p1" ? ["Dev"] : [])}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Save risk/i }),
    ).not.toBeDisabled();
    expect(
      screen.queryByText(/no stages assigned — contact admin/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save risk/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      productId: "p-foreign",
      productName: "Payments Gateway",
    });
  });

  it("shows ONLY contact-admin (never the stale required-stage error) after a prior required-stage error then a switch to a zero-owned product", () => {
    const twoProducts: Product[] = [
      { id: "p1", name: "CRM", overallStatus: "on-track", stages: [] },
      { id: "p2", name: "Billing", overallStatus: "on-track", stages: [] },
    ];
    render(
      <RiskEditDialog
        open
        risk={null}
        products={twoProducts}
        onSave={vi.fn()}
        onCancel={() => undefined}
        defaultProductId="p1"
        stagesForProduct={(id) => (id === "p1" ? ["Dev", "Testing"] : [])}
      />,
    );

    // Trigger the required-stage error on the multi-stage product: empty
    // selection + Save sets errors.stageNames = "Select at least one stage.".
    fireEvent.change(screen.getByLabelText(/^Risk \*/i), {
      target: { value: "Vendor delay" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Slips Q3" },
    });
    fireEvent.change(screen.getByLabelText(/^Mitigation \*/i), {
      target: { value: "Escalate" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save risk/i }));
    expect(screen.getByText(/Select at least one stage/i)).toBeInTheDocument();

    // Switch to the zero-owned-stage product: the stale required-stage error
    // must NOT co-render with the contact-admin dead-end message.
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "product:p2" },
    });

    expect(
      screen.getByText(/no stages assigned — contact admin/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Select at least one stage/i),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save risk/i })).toBeDisabled();
  });
});

describe("RiskEditDialog — classification field order", () => {
  it("gives the severity choices their visible label as an accessible name", () => {
    render(
      <RiskEditDialog
        open
        risk={null}
        products={products}
        onSave={vi.fn()}
        onCancel={() => undefined}
        defaultProductId="p1"
        stagesForProduct={() => ["Development", "Testing"]}
      />,
    );

    expect(screen.getByRole("group", { name: "Severity" })).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Severity" }),
    ).toHaveAccessibleDescription(
      "At risk = needs attention; Blocked = work stopped.",
    );
  });

  it("orders the classification panel Product → Stages → Severity", () => {
    render(
      <RiskEditDialog
        open
        risk={null}
        products={products}
        onSave={vi.fn()}
        onCancel={() => undefined}
        defaultProductId="p1"
        stagesForProduct={() => ["Development", "Testing"]}
      />,
    );

    const product = screen.getByLabelText("Product");
    const stages = screen.getByText("Stage");
    const severity = screen.getByText("Severity");

    // The spec requires the same control order across all three dialogs
    // (item/decision render Product → Stages → Status). A node FOLLOWS another
    // when DOCUMENT_POSITION_FOLLOWING is set in compareDocumentPosition.
    const FOLLOWING = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(product.compareDocumentPosition(stages) & FOLLOWING).toBeTruthy();
    expect(stages.compareDocumentPosition(severity) & FOLLOWING).toBeTruthy();
  });
});

describe("RiskEditDialog — activity parenting", () => {
  const oneProduct: Product[] = [
    { id: "p1", name: "CRM", overallStatus: "on-track", stages: [] },
  ];
  const activities = [{ id: "act1", name: "Jira triage duty" }];

  it("hides the stage step and saves an activity-parented risk with no stage", () => {
    const onSave = vi.fn();
    render(
      <RiskEditDialog
        open
        risk={null}
        products={oneProduct}
        activities={activities}
        onSave={onSave}
        onCancel={() => undefined}
        defaultProductId="p1"
        stagesForProduct={() => ["Dev", "Testing"]}
      />,
    );

    // A product parent shows the stage step.
    expect(screen.getByText(/^Stage(?: \*)?$/i)).toBeInTheDocument();

    // Switch the parent to the activity — the stage step disappears.
    fireEvent.change(screen.getByLabelText("Parent"), {
      target: { value: "activity:act1" },
    });
    expect(screen.queryByText(/^Stage(?: \*)?$/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Risk \*/i), {
      target: { value: "Vendor delay" },
    });
    fireEvent.change(screen.getByLabelText(/^Impact \*/i), {
      target: { value: "Slips Q3" },
    });
    fireEvent.change(screen.getByLabelText(/^Mitigation \*/i), {
      target: { value: "Escalate" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save risk/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0]?.[0] as {
      activityId?: string | null;
      productId: string;
      text: string;
      stageNames?: string[];
    };
    expect(saved).toMatchObject({
      activityId: "act1",
      productId: "",
      text: "Vendor delay",
    });
    expect(saved.stageNames).toEqual([]);
  });
});

describe("RiskEditDialog discard guard", () => {
  it("asks before discarding typed text on Escape and keeps it on Keep editing", () => {
    const onCancel = vi.fn();
    render(
      <RiskEditDialog
        open
        risk={null}
        products={products}
        onSave={vi.fn()}
        onCancel={onCancel}
        defaultProductId="p1"
        stagesForProduct={() => ["Dev"]}
      />,
    );
    const text = screen.getByLabelText(/^Risk \*/i);
    fireEvent.change(text, { target: { value: "Vendor delay" } });
    fireEvent.keyDown(text, { key: "Escape" });

    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Discard changes?",
    );
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByLabelText(/^Risk \*/i)).toHaveValue("Vendor delay");
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("asks before discarding when only the severity changed", () => {
    const onCancel = vi.fn();
    render(
      <RiskEditDialog
        open
        risk={null}
        products={products}
        onSave={vi.fn()}
        onCancel={onCancel}
        defaultProductId="p1"
        initialSeverity="at-risk"
        stagesForProduct={() => ["Dev"]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Blocked" }));
    fireEvent.keyDown(screen.getByLabelText(/^Risk \*/i), { key: "Escape" });

    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Discard changes?",
    );
    expect(onCancel).not.toHaveBeenCalled();
  });
});

// Two independently open risk editors (the bounded component/story co-mount
// scope) must not share document-global ids, or one dialog's labels and
// descriptions resolve into the other.
describe("RiskEditDialog — co-mounted instances keep their own ids", () => {
  it("derives unique ids and resolves every label/description inside its dialog", () => {
    render(
      <>
        <RiskEditDialog
          open
          risk={null}
          products={products}
          onSave={vi.fn()}
          onCancel={() => undefined}
          defaultProductId="p1"
          stagesForProduct={() => ["Dev"]}
        />
        <RiskEditDialog
          open
          risk={null}
          products={products}
          onSave={vi.fn()}
          onCancel={() => undefined}
          defaultProductId="p1"
          stagesForProduct={() => ["Dev"]}
        />
      </>,
    );

    const dialogs = screen.getAllByRole("dialog");
    expect(dialogs).toHaveLength(2);

    const ids = dialogs.flatMap((dialog) =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>("[id]"),
        (node) => node.id,
      ),
    );
    expect(new Set(ids).size).toBe(ids.length);

    for (const dialog of dialogs) {
      for (const label of Array.from(
        dialog.querySelectorAll<HTMLLabelElement>("label[for]"),
      )) {
        const target = document.getElementById(label.htmlFor);
        expect(target).not.toBeNull();
        expect(dialog.contains(target)).toBe(true);
      }

      const describedNodes = Array.from(
        dialog.querySelectorAll<HTMLElement>("[aria-describedby]"),
      );
      expect(describedNodes.length).toBeGreaterThan(0);
      for (const node of describedNodes) {
        for (const token of (node.getAttribute("aria-describedby") ?? "")
          .split(" ")
          .filter(Boolean)) {
          const target = document.getElementById(token);
          expect(target).not.toBeNull();
          expect(dialog.contains(target)).toBe(true);
        }
      }

      expect(within(dialog).getByLabelText(/^Risk \*/i)).toBeInTheDocument();
    }
  });

  it("disables save button and indicates pending state when isPending is true", () => {
    render(
      <RiskEditDialog
        open={true}
        isPending={true}
        risk={null}
        products={products}
        stagesForProduct={() => ["Dev"]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const saveButton = screen.getByRole("button", { name: "Saving…" });
    expect(saveButton).toBeDisabled();
    expect(saveButton).toHaveAttribute("aria-busy", "true");
  });
});

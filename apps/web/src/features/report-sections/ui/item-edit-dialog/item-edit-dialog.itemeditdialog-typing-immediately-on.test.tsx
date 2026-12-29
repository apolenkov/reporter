// One mounted dialog retains its draft across parent callback identity changes.

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SAFE_TEXT_MAX_LENGTH, safeText } from "@weeklyreport/shared";
import { describe, expect, it, type Mock, vi } from "vitest";

import type { KanbanItem, Product } from "../../model/status-overview-next-step/types";
import { ItemEditDialog } from "./item-edit-dialog";

const products: Product[] = [
  { id: "p1", name: "DevOps Tools", overallStatus: "on-track", stages: [] },
];

type SaveSpy = Mock<(next: KanbanItem) => void>;

function expectSharedSave(
  onSave: SaveSpy,
  { paused, value, productId }: { paused: boolean; value: string; productId: string },
): void {
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave.mock.calls[0]?.[0]).toMatchObject({
    [paused ? "pausedReason" : "nextStepText"]: value,
    status: paused ? "paused" : "in-progress",
    productId,
  });
}

function expectRefusedSave(onSave: SaveSpy, field: HTMLElement, value: string): void {
  expect(onSave).not.toHaveBeenCalled();
  expect(field).toHaveValue(value);
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect(field).toHaveFocus();
}

function expectResumedSave(
  onSave: SaveSpy,
  expected: {
    description: string;
    plan: string;
    remaining: string | undefined;
    productId: string;
  },
): void {
  const { description, plan, remaining, productId } = expected;
  if (remaining || !description) {
    expect(onSave).not.toHaveBeenCalled();
    return;
  }
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave.mock.calls[0]?.[0]).toMatchObject({
    text: description,
    nextStepText: plan,
    status: "in-progress",
    productId,
    stageNames: ["Development"],
  });
}

describe("ItemEditDialog — typing immediately on open", () => {
  it("preserves text typed immediately after the dialog opens (create mode)", () => {
    const onSave = vi.fn();
    render(
      <ItemEditDialog
        open={true}
        item={null}
        products={products}
        week="current"
        defaultProductId="p1"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    // Simulate typing before any async effects could run
    const textField = screen.getByLabelText(/Description \*/i);
    fireEvent.change(textField, { target: { value: "typed immediately" } });

    // No re-renders or async ops — text must be exactly what was typed
    expect(textField).toHaveValue("typed immediately");
  });

  it("preserves text typed immediately after the dialog opens (edit mode)", () => {
    const onSave = vi.fn();
    const item: KanbanItem = {
      id: "item-imm",
      parent: { kind: "product", id: "p1" },
      productId: "p1",
      productName: "DevOps Tools",
      activityId: null,
      text: "existing text",
      status: "in-progress",
      author: "Test Lead",
      stageNames: [],
    };

    render(
      <ItemEditDialog
        open={true}
        item={item}
        products={products}
        week="current"
        onSave={onSave}
        onCancel={() => undefined}
      />,
    );

    const textField = screen.getByLabelText(/Description \*/i);
    fireEvent.change(textField, {
      target: { value: "existing text — amended" },
    });

    expect(textField).toHaveValue("existing text — amended");
  });
});

describe("ItemEditDialog — shared next-step and pause boundaries", () => {
  const unicodeProductId = "11111111-1111-4111-8111-111111111111";
  const currentProducts: Product[] = [
    {
      id: unicodeProductId,
      name: "Synthetic product",
      overallStatus: "on-track",
      stages: [],
    },
  ];

  it.each([
    ["next step", "non-BMP boundary", { value: "😀".repeat(500), accepted: true }],
    ["next step", "non-BMP overflow", { value: "😀".repeat(501), accepted: false }],
    ["next step", "ASCII boundary", { value: "A".repeat(500), accepted: true }],
    ["pause reason", "non-BMP boundary", { value: "😀".repeat(500), accepted: true }],
    ["pause reason", "non-BMP overflow", { value: "😀".repeat(501), accepted: false }],
    ["pause reason", "ASCII boundary", { value: "A".repeat(500), accepted: true }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("saves %s using the shared metric for %s", async (kind, _name, sample) => {
    const { value, accepted } = sample;
    const user = userEvent.setup();
    expect(safeText().safeParse(value).success).toBe(accepted);
    const onSave = vi.fn<(next: KanbanItem) => void>();
    render(
      <ItemEditDialog
        open
        item={null}
        products={currentProducts}
        week="current"
        currentUserName="Synthetic lead"
        defaultProductId={unicodeProductId}
        stagesForProduct={() => ["Development"]}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );
    await user.type(screen.getByLabelText("Description *"), "Ship this update");
    const paused = kind === "pause reason";
    if (paused) await user.click(screen.getByRole("button", { name: /Paused/ }));
    const field = screen.getByRole("textbox", {
      name: paused ? /Pause reason/ : /Next step/,
    });
    await user.click(field);
    await user.paste(value);
    await user.click(screen.getByRole("button", { name: "Save item" }));
    if (accepted) expectSharedSave(onSave, { paused, value, productId: unicodeProductId });
    else expectRefusedSave(onSave, field, value);
  });

  it("counts the trimmed pause reason that Save persists", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<(next: KanbanItem) => void>();
    render(
      <ItemEditDialog
        open
        item={null}
        products={currentProducts}
        week="current"
        currentUserName="Synthetic lead"
        defaultProductId={unicodeProductId}
        stagesForProduct={() => ["Development"]}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );
    await user.type(screen.getByLabelText("Description *"), "Ship this update");
    await user.click(screen.getByRole("button", { name: /Paused/ }));
    const field = screen.getByRole("textbox", { name: /Pause reason/ });
    await user.click(field);
    // The raw draft exceeds the limit only through whitespace Save trims, so
    // neither the counter nor aria-invalid may report an overflow.
    await user.paste(`  ${"A".repeat(SAFE_TEXT_MAX_LENGTH)}  `);
    expect(
      screen.getByText(new RegExp(`${SAFE_TEXT_MAX_LENGTH} / ${SAFE_TEXT_MAX_LENGTH} characters`)),
    ).toBeVisible();
    expect(screen.queryByText(/over the limit/)).toBeNull();
    expect(field).toHaveAttribute("aria-invalid", "false");
    await user.click(screen.getByRole("button", { name: "Save item" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      pausedReason: "A".repeat(SAFE_TEXT_MAX_LENGTH),
      status: "paused",
      productId: unicodeProductId,
    });
  });
});

it("validates an unresolved requested parent and recovers through the public picker", () => {
  const onSave = vi.fn();
  const available: Product[] = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "CRM",
      overallStatus: "on-track",
      stages: [],
    },
  ];
  render(
    <ItemEditDialog
      open
      item={null}
      week="current"
      products={available}
      defaultProductId="22222222-2222-4222-8222-222222222222"
      stagesForProduct={() => ["Development"]}
      onSave={onSave}
      onCancel={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText(/Description \*/i), {
    target: { value: "Deliver the pipeline" },
  });
  const save = screen.getByRole("button", { name: "Save item" });
  expect(save).toBeEnabled();
  expect(screen.queryByText(/contact.*admin/i)).toBeNull();
  fireEvent.click(save);
  expect(onSave).not.toHaveBeenCalled();
  const picker = screen.getByLabelText("Report object");
  expect(picker).toHaveAttribute("aria-invalid", "true");
  expect(picker).toHaveFocus();
  fireEvent.change(picker, {
    target: { value: "product:11111111-1111-4111-8111-111111111111" },
  });
  expect(picker).toHaveAttribute("aria-invalid", "false");
  fireEvent.click(save);
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave.mock.calls[0]?.[0]).toMatchObject({
    productId: "11111111-1111-4111-8111-111111111111",
    stageNames: ["Development"],
    text: "Deliver the pipeline",
  });
});

describe("ItemEditDialog — reported status-dependent validation", () => {
  const productId = "11111111-1111-4111-8111-111111111111";
  const currentProducts: Product[] = [
    { id: productId, name: "Platform", overallStatus: "on-track", stages: [] },
  ];
  it.each([
    {
      label: "valid retained next step",
      plan: "Watch the deployment",
      description: "Ship this update",
      remaining: undefined,
    },
    {
      label: "over-limit retained next step",
      plan: "x".repeat(501),
      description: "Ship this update",
      remaining: "Next step must be 500 characters or fewer.",
    },
    {
      label: "unrelated description error",
      plan: "Watch the deployment",
      description: "",
      remaining: undefined,
    },
  ])(
    "refreshes reported validation on Resume: $label",
    async ({ plan, description, remaining }) => {
      const user = userEvent.setup();
      const onSave = vi.fn<(item: KanbanItem) => void>();
      render(
        <ItemEditDialog
          open
          item={null}
          products={currentProducts}
          week="current"
          currentUserName="Synthetic lead"
          defaultProductId={productId}
          stagesForProduct={() => ["Development"]}
          onSave={onSave}
          onCancel={vi.fn()}
        />,
      );
      const text = screen.getByLabelText("Description *");
      if (description) await user.type(text, description);
      const field = screen.getByRole("textbox", { name: /Next step/ });
      await user.click(field);
      await user.paste(plan);
      await user.click(screen.getByRole("button", { name: /Done/ }));
      await user.click(screen.getByRole("button", { name: "Save item" }));
      expect(
        screen.getByText("A completed item cannot have a next step. Resume it or clear the plan."),
      ).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: /In Progress/i }));
      expect(
        screen.queryByText(
          "A completed item cannot have a next step. Resume it or clear the plan.",
        ),
      ).not.toBeInTheDocument();
      expect(field).toHaveValue(plan);
      if (remaining) expect(screen.getByText(remaining)).toBeInTheDocument();
      else expect(field).toHaveAttribute("aria-invalid", "false");
      if (!description) expect(screen.getByText("Description is required")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Save item" }));
      expectResumedSave(onSave, { description, plan, remaining, productId });
    },
  );

  it("disables save button and indicates pending state when isPending is true", () => {
    render(
      <ItemEditDialog
        open={true}
        isPending={true}
        item={null}
        products={products}
        week="current"
        defaultProductId="p1"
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

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { createDraftStageMemory } from "../../model/draft-stage-memory";
import type { KanbanItem, Product } from "../../model/status-overview-next-step/types";
import { DraftStageMemoryProvider } from "../draft-stage-memory-context";
import { ItemInlineEditor } from "../item-inline-editor/item-inline-editor";
import { ItemEditDialog } from "./item-edit-dialog";

const PRODUCT: Product = {
  id: "p-multi",
  name: "Payments",
  overallStatus: "on-track",
  stages: [
    {
      stageName: "Development",
      status: "on-track",
      ownership: "mine",
      assignee: null,
    },
    {
      stageName: "Testing",
      status: "on-track",
      ownership: "mine",
      assignee: null,
    },
  ],
};

const SINGLE_PRODUCT: Product = {
  id: "p-single",
  name: "Onboarding",
  overallStatus: "on-track",
  stages: [
    {
      stageName: "Development",
      status: "on-track",
      ownership: "mine",
      assignee: null,
    },
  ],
};

function stagesForProduct(productId: string): readonly string[] {
  if (productId === PRODUCT.id) return ["Development", "Testing"];
  if (productId === SINGLE_PRODUCT.id) return ["Development"];
  return [];
}

function remembered(stageName: string) {
  const memory = createDraftStageMemory();
  const recordId = "saved-item";
  memory.stageChangedSelections([{ recordId, productId: PRODUCT.id, stageNames: [stageName] }]);
  memory.confirmPersisted({
    items: [{ id: recordId, projectId: PRODUCT.id, stageNames: [stageName] }],
    risks: [],
    decisions: [],
  });
  return memory;
}

function renderCreate(memory: ReturnType<typeof createDraftStageMemory>, onSave = vi.fn()) {
  const view = render(
    <DraftStageMemoryProvider memory={memory}>
      <ItemEditDialog
        open
        item={null}
        products={[PRODUCT, SINGLE_PRODUCT]}
        activities={[{ id: "a-1", name: "On-call duty" }]}
        week="current"
        defaultProductId={PRODUCT.id}
        stagesForProduct={stagesForProduct}
        onSave={onSave}
        onCancel={vi.fn()}
      />
    </DraftStageMemoryProvider>,
  );
  return { onSave, unmount: view.unmount };
}

describe("ItemEditDialog — editable draft stage default", () => {
  it("blocks a revoked default until the object itself has no stages", () => {
    const props = {
      open: true,
      item: null,
      week: "current" as const,
      defaultProductId: SINGLE_PRODUCT.id,
      onCancel: vi.fn(),
      onSave: vi.fn(),
    };
    const { rerender } = render(
      <ItemEditDialog {...props} products={[SINGLE_PRODUCT]} stagesForProduct={stagesForProduct} />,
    );
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: "Draft" } });
    const save = screen.getByRole("button", { name: "Save item" });
    const product = { ...SINGLE_PRODUCT, stages: [], unstaged: false };
    rerender(<ItemEditDialog {...props} products={[product]} stagesForProduct={() => []} />);
    expect(save).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter", ctrlKey: true });
    expect(props.onSave).not.toHaveBeenCalled();
    rerender(<ItemEditDialog {...props} products={[{ ...product, unstaged: true }]} />);
    expect(screen.queryByRole("group", { name: "Stage" })).toBeNull();
    fireEvent.click(save);
    expect(props.onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ productId: product.id, stageNames: [], text: "Draft" }),
    );
  });

  it("visibly pre-selects the remembered stage for a new item", () => {
    renderCreate(remembered("Testing"));

    expect(screen.getByRole("checkbox", { name: "Testing" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Development" })).not.toBeChecked();
  });

  it("keeps the default editable: clearing it cannot select every owned stage", () => {
    const { onSave } = renderCreate(remembered("Testing"));
    fireEvent.change(screen.getByRole("textbox", { name: /Description/ }), {
      target: { value: "Ship the importer" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Testing" }));
    fireEvent.click(screen.getByRole("button", { name: "Save item" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Select at least one stage.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Development" })).not.toBeChecked();
  });

  it("keeps a saved record's stages instead of the remembered default", () => {
    const edited: KanbanItem = {
      id: "item-1",
      parent: { kind: "product", id: PRODUCT.id },
      productId: PRODUCT.id,
      productName: PRODUCT.name,
      activityId: null,
      text: "Ship the importer",
      status: "in-progress",
      author: "Test Lead",
      stageNames: ["Development"],
    };
    render(
      <DraftStageMemoryProvider memory={remembered("Testing")}>
        <ItemEditDialog
          open
          item={edited}
          products={[PRODUCT, SINGLE_PRODUCT]}
          week="current"
          stagesForProduct={stagesForProduct}
          onSave={vi.fn()}
          onCancel={vi.fn()}
        />
      </DraftStageMemoryProvider>,
    );

    expect(screen.getByRole("checkbox", { name: "Development" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Testing" })).not.toBeChecked();
  });

  it("shows no stage choice for an activity parent", () => {
    render(
      <DraftStageMemoryProvider memory={remembered("Testing")}>
        <ItemEditDialog
          open
          item={null}
          products={[PRODUCT, SINGLE_PRODUCT]}
          activities={[{ id: "a-1", name: "On-call duty" }]}
          week="current"
          defaultActivityId="a-1"
          stagesForProduct={stagesForProduct}
          onSave={vi.fn()}
          onCancel={vi.fn()}
        />
      </DraftStageMemoryProvider>,
    );

    expect(screen.getAllByRole("checkbox")).toEqual([
      screen.getByRole("checkbox", { name: "Priority" }),
    ]);
  });

  it("keeps the remembered stage when the dialog remounts", () => {
    const memory = remembered("Testing");
    const first = renderCreate(memory);
    expect(screen.getByRole("checkbox", { name: "Testing" })).toBeChecked();
    first.unmount();

    renderCreate(memory);
    expect(screen.getByRole("checkbox", { name: "Testing" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Development" })).not.toBeChecked();
  });

  it("does not let a cancelled edit become the remembered stage", () => {
    const memory = remembered("Development");
    const onCancel = vi.fn();
    render(
      <DraftStageMemoryProvider memory={memory}>
        <ItemEditDialog
          open
          item={{
            id: "saved-item",
            parent: { kind: "product", id: PRODUCT.id },
            productId: PRODUCT.id,
            productName: PRODUCT.name,
            activityId: null,
            text: "Ship the importer",
            status: "in-progress",
            author: "Test Lead",
            stageNames: ["Development"],
          }}
          products={[PRODUCT, SINGLE_PRODUCT]}
          week="current"
          stagesForProduct={stagesForProduct}
          onSave={vi.fn()}
          onCancel={onCancel}
        />
      </DraftStageMemoryProvider>,
    );

    // The lead changes the record's stage to Testing alone and cancels.
    fireEvent.click(screen.getByRole("checkbox", { name: "Development" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Testing" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onCancel).toHaveBeenCalledOnce();

    // Cancel records no pending choice: an accepted save of that record which
    // carries Testing must not turn the discarded selection into the default.
    memory.confirmPersisted({
      items: [{ id: "saved-item", projectId: PRODUCT.id, stageNames: ["Testing"] }],
      risks: [],
      decisions: [],
    });
    expect(memory.recall(PRODUCT.id)).toBe("Development");
  });

  it("shows no remembered stage when the dialog has no memory provider", () => {
    render(
      <ItemEditDialog
        open
        item={null}
        products={[PRODUCT, SINGLE_PRODUCT]}
        week="current"
        defaultProductId={PRODUCT.id}
        stagesForProduct={stagesForProduct}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "Testing" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Development" })).not.toBeChecked();
  });
});

it("reopens a weekly item and requires stages again after switching back", async () => {
  const user = userEvent.setup();
  const weekly: Product = {
    id: "weekly",
    name: "Payments",
    overallStatus: "on-track",
    stages: [],
    unstaged: true,
  };
  const onSave = vi.fn<(item: KanbanItem) => void>();
  const props = {
    item: null,
    defaultProductId: PRODUCT.id,
    week: "current" as const,
    currentUserName: "Lead",
    onCancel: vi.fn(),
    products: [PRODUCT, weekly],
    stagesForProduct,
    onSave,
  };
  const { rerender } = render(<ItemInlineEditor {...props} />);
  await user.type(screen.getByRole("textbox", { name: /Description/ }), "Release");
  await user.click(screen.getByRole("button", { name: "Development" }));
  await user.selectOptions(screen.getByLabelText("Report object"), "product:weekly");
  await user.click(screen.getByRole("button", { name: "Save" }));
  const saved = onSave.mock.calls[0]?.[0];
  expect(saved).toMatchObject({ productId: weekly.id, activityId: null, stageNames: [] });
  if (!saved) throw new Error("Missing weekly item");
  rerender(<ItemInlineEditor key="edit" {...props} item={saved} />);
  expect(screen.getByLabelText("Report object")).toHaveValue("product:weekly");
  expect(screen.queryByRole("group", { name: /Stage/ })).toBeNull();
  await user.type(screen.getByRole("textbox", { name: /Description/ }), " complete");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(onSave).toHaveBeenLastCalledWith({ ...saved, text: "Release complete" });
  rerender(<ItemInlineEditor key="edit" {...props} products={[PRODUCT]} item={saved} />);
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  fireEvent.submit(screen.getByRole("form"));
  expect(onSave).toHaveBeenCalledTimes(2);
  rerender(<ItemInlineEditor key="edit" {...props} item={saved} />);
  await user.selectOptions(screen.getByLabelText("Report object"), `product:${PRODUCT.id}`);
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(onSave).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Select at least one stage.")).toBeVisible();
});

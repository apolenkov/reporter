import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { KanbanItem, Product } from "../../../model/status-overview-next-step/types";
import { ItemInlineEditor } from "../../item-inline-editor/item-inline-editor";
import { RecordHeaderActions } from "../../overview-record-context/overview-record-context";

const products: Product[] = [
  {
    id: "product",
    name: "Payments",
    overallStatus: "on-track",
    stages: [
      {
        stageName: "Development",
        ownership: "mine",
        status: "on-track",
        assignee: "Lead",
      },
    ],
  },
];
const base = {
  item: null,
  products,
  defaultProductId: "product",
  week: "current" as const,
  stagesForProduct: () => ["Development"],
  currentUserName: "Lead",
  onCancel: vi.fn(),
};

describe("ItemInlineEditor layout and actions", () => {
  it("stacks description, stages and status in one column", () => {
    render(
      <ItemInlineEditor
        {...base}
        stagesForProduct={() => ["Development", "Testing"]}
        onSave={vi.fn()}
      />,
    );
    const description = screen.getByRole("textbox", { name: /Description/ });
    const fields = description.closest("fieldset");
    expect(fields).toHaveClass("grid-cols-1");
    expect(fields?.children[0]).toContainElement(description);
    expect(fields?.children[1]?.querySelector('fieldset[name="stageNames"]')).toBeInTheDocument();
    expect(fields?.children[2]).toContainElement(screen.getByRole("button", { name: "Done" }));
  });

  it("keeps one priority checkbox beside the object name and delete action", () => {
    render(
      <RecordHeaderActions value={<button type="button">Delete</button>}>
        <ItemInlineEditor {...base} onSave={vi.fn()} />
      </RecordHeaderActions>,
    );
    const heading = screen.getByRole("button", { name: "Delete" }).parentElement;
    expect(heading).toHaveTextContent("Payments");
    expect(heading).toContainElement(screen.getByRole("checkbox", { name: "Priority" }));
    expect(screen.getByRole("textbox", { name: /Description/ })).toHaveFocus();
  });

  it("keeps serial entry by shortcut without a second save button", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onSaveAndAddAnother = vi.fn();
    render(
      <ItemInlineEditor
        {...base}
        item={null}
        onSave={onSave}
        onSaveAndAddAnother={onSaveAndAddAnother}
      />,
    );

    expect(screen.queryByRole("button", { name: "Save and add another" })).toBeNull();
    await user.type(screen.getByRole("textbox", { name: /Description/ }), "First batch item");
    await user.keyboard("{Control>}{Shift>}{Enter}{/Shift}{/Control}");

    expect(onSaveAndAddAnother).toHaveBeenCalledTimes(1);
    expect(onSaveAndAddAnother).toHaveBeenCalledWith(
      expect.objectContaining({ text: "First batch item" }),
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("does not render Save and add another button in edit mode", () => {
    const onSave = vi.fn();
    const onSaveAndAddAnother = vi.fn();
    const existingItem: KanbanItem = {
      id: "item-1",
      parent: { kind: "product", id: "product" },
      productId: "product",
      productName: "Lead project",
      activityId: null,
      text: "Existing text",
      status: "in-progress",
      author: "Lead",
      stageNames: ["Development"],
    };
    render(
      <ItemInlineEditor
        {...base}
        item={existingItem}
        onSave={onSave}
        onSaveAndAddAnother={onSaveAndAddAnother}
      />,
    );

    expect(screen.queryByRole("button", { name: "Save and add another" })).toBeNull();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Product } from "../../model/status-overview-next-step/types";
import { ItemInlineEditor } from "./item-inline-editor";

const products: Product[] = [
  { id: "product", name: "Payments", overallStatus: "on-track", stages: [] },
];

describe("ItemInlineEditor keyboard", () => {
  it("hears Escape from every control of the form", () => {
    render(
      <ItemInlineEditor
        item={null}
        products={products}
        defaultProductId="product"
        week="current"
        stagesForProduct={() => ["Development", "Testing"]}
        currentUserName="Lead"
        onSave={vi.fn()}
        onSaveAndAddAnother={vi.fn()}
        onWeekChange={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText("Edit details"));
    const controls = screen
      .getByRole("form")
      .querySelectorAll<HTMLElement>("button, input, select:not(:disabled), textarea, summary");
    expect(controls.length).toBeGreaterThan(10);
    for (const control of controls) {
      // A prevented event shows the form's handler ran for this control.
      expect(fireEvent.keyDown(control, { key: "Escape" }), control.outerHTML).toBe(false);
    }
  });
});

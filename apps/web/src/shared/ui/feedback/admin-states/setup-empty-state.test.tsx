import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { OpenSetupStepContext } from "../../../hooks/query/use-open-setup-step";
import type { SetupStep } from "../../../model/setup-steps";
import { SetupEmptyState } from "./setup-empty-state";

function renderAt(open: SetupStep | undefined) {
  const onAdd = vi.fn();
  render(
    <OpenSetupStepContext value={open}>
      <SetupEmptyState
        title="No products"
        needs={["groups", "users"]}
        addLabel="Add product"
        onAdd={onAdd}
      />
    </OpenSetupStepContext>,
  );
  return onAdd;
}

describe("SetupEmptyState", () => {
  it("leads to the step the list waits for instead of adding", () => {
    renderAt("users");

    expect(screen.getByRole("link", { name: "Add people and assign Reporters" })).toHaveAttribute(
      "href",
      "/admin?tab=users",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each(["products", "periods", undefined] as const)(
    "offers to add once the earlier steps are done (open step: %s)",
    async (open) => {
      const onAdd = renderAt(open);

      await userEvent.click(screen.getByRole("button", { name: "Add product" }));

      expect(onAdd).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("link")).toBeNull();
    },
  );
});

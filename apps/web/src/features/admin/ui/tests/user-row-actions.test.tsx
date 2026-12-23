// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AdminUserView } from "../../model/admin-types/admin-types";
import { UserRowActions } from "../use-products-tab-state/user-row-actions";

const user: AdminUserView = {
  id: "user-1",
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

function renderActions(overrides: Partial<Parameters<typeof UserRowActions>[0]> = {}) {
  return render(
    <UserRowActions
      user={user}
      deactivatePending={false}
      activatePending={false}
      onEdit={vi.fn()}
      onDeactivate={vi.fn()}
      onActivate={vi.fn()}
      onDelete={vi.fn()}
      {...overrides}
    />,
  );
}

describe("UserRowActions", () => {
  it("keeps deactivation and activation neutral inside the menu", async () => {
    const userEventApi = userEvent.setup();
    renderActions();

    await userEventApi.click(screen.getByRole("button", { name: "More actions for Alice Lead" }));
    const deactivate = screen.getByRole("menuitem", { name: "Deactivate Alice Lead" });
    expect(deactivate).toHaveAttribute("data-variant", "default");
    expect(deactivate.className).not.toMatch(/(?:^|\s)text-destructive(?:\s|$)/);
    expect(screen.getByRole("menuitem", { name: "Delete user" })).toHaveAttribute(
      "data-variant",
      "destructive",
    );
  });

  it("shows Activate for an inactive user", async () => {
    const userEventApi = userEvent.setup();
    renderActions({ user: { ...user, isActive: false } });

    await userEventApi.click(screen.getByRole("button", { name: "More actions for Alice Lead" }));
    expect(screen.getByRole("menuitem", { name: "Activate Alice Lead" })).toBeInTheDocument();
  });

  it("gives every user action the mobile touch-target floor", async () => {
    const userEventApi = userEvent.setup();
    renderActions();

    for (const name of ["Edit Alice Lead", "More actions for Alice Lead"]) {
      const action = screen.getByRole("button", { name });
      expect(action.className).toMatch(/max-md:(min-h|size)-\(--touch-target-min\)/);
    }

    await userEventApi.click(screen.getByRole("button", { name: "More actions for Alice Lead" }));
    expect(screen.getByRole("menuitem", { name: "Delete user" })).toHaveClass(
      "max-md:min-h-[var(--touch-target-min)]",
    );
    expect(screen.getByRole("menuitem", { name: "Deactivate Alice Lead" })).toHaveClass(
      "max-md:min-h-[var(--touch-target-min)]",
    );
  });
});

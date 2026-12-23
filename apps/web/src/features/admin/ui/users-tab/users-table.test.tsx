import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AdminUserView } from "../../model/admin-types/admin-types";
import { UsersTable } from "./users-table";

const USER: AdminUserView = {
  id: "user-1",
  name: "Ivanova Alice",
  lastName: "Ivanova",
  firstName: "Alice",
  middleName: null,
  email: "alice.with.a.long.email.address@example.com",
  position: "Engineering Team Lead",
  role: "lead",
  groupId: "group-1",
  department: "Platform Engineering",
  isActive: false,
};

describe("UsersTable desktop row density", () => {
  it("keeps Edit and the menu on one 32px line inside a 56px row", () => {
    render(
      <UsersTable
        users={[USER]}
        activatePending={false}
        deactivatePending={false}
        onEdit={vi.fn()}
        onActivate={vi.fn()}
        onDeactivate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const row = screen.getByText("Ivanova A.").closest("tr");
    if (!(row instanceof HTMLElement)) throw new TypeError("User row missing");
    const edit = within(row).getByRole("button", { name: "Edit Ivanova Alice" });
    const more = within(row).getByRole("button", { name: "More actions for Ivanova Alice" });

    expect(edit).toHaveAttribute("data-size", "sm");
    expect(edit).toHaveClass("min-h-8");
    expect(more).toHaveAttribute("data-size", "icon-sm");
    expect(more).toHaveClass("size-8");
    for (const control of [edit, more]) {
      expect(control.closest("td")).toHaveClass("sm:py-3", "sm:align-middle");
    }
    for (const cell of within(row).getAllByRole("cell")) {
      expect(cell).toHaveClass("sm:align-middle");
    }
    expect(edit.parentElement).toHaveClass("sm:flex-nowrap", "gap-2");
    expect(within(row).queryByRole("button", { name: /Deactivate/ })).not.toBeInTheDocument();
  });
});

describe("UsersTable responsive rows", () => {
  it("stacks each record with labelled metadata and the same reachable actions", async () => {
    const onEdit = vi.fn();
    const onActivate = vi.fn();
    const onDelete = vi.fn();
    render(
      <UsersTable
        users={[USER]}
        activatePending={false}
        deactivatePending={false}
        onEdit={onEdit}
        onActivate={onActivate}
        onDeactivate={vi.fn()}
        onDelete={onDelete}
      />,
    );
    const user = userEvent.setup();
    const row = screen.getByText("Ivanova A.").closest("tr");
    if (!(row instanceof HTMLElement)) throw new TypeError("User row missing");

    expect(row).toHaveClass("grid", "sm:table-row");
    expect(row).not.toHaveClass("opacity-60");
    const record = within(row);
    expect(record.getByText("inactive")).toBeInTheDocument();
    for (const label of ["Email", "Role", "Group", "Position"]) {
      expect(record.getByText(label)).toHaveClass("sm:hidden");
    }
    expect(record.getByText(USER.email)).toHaveTextContent(USER.email);
    expect(record.getByText(USER.department)).toBeInTheDocument();
    expect(record.getByText("Engineering Team Lead")).toBeInTheDocument();
    await user.click(record.getByRole("button", { name: "Edit Ivanova Alice" }));
    expect(onEdit).toHaveBeenCalledWith(USER);
    await user.click(record.getByRole("button", { name: "More actions for Ivanova Alice" }));
    await user.click(screen.getByRole("menuitem", { name: "Activate Ivanova Alice" }));
    expect(onActivate).toHaveBeenCalledWith(USER);
    await user.click(record.getByRole("button", { name: "More actions for Ivanova Alice" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete user" }));
    expect(onDelete).toHaveBeenCalledWith(USER, expect.any(HTMLButtonElement));
  });
});

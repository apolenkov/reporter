import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AdminUserView } from "../../model/admin-types/admin-types";
import { UsersTable } from "./users-table";

function user(id: string, name: string, extra?: Partial<AdminUserView>): AdminUserView {
  const [lastName = name, ...rest] = name.split(" ");
  return {
    id,
    name,
    lastName,
    firstName: rest.join(" ") || name,
    middleName: null,
    email: `${id}@example.com`,
    position: null,
    role: "lead",
    groupId: "group-1",
    department: "Platform",
    isActive: true,
    ...extra,
  };
}

const IVANOVA = user("u-i", "Ivanova Alice", { role: "admin", department: "Alpha" });
const PETROVA = user("u-p", "Petrova Boris", { role: "head", department: "Mid" });
const FEDOROVA = user("u-f", "Fedorova Vera", { department: "Zeta" });

function renderTable(users: readonly AdminUserView[]): void {
  render(
    <UsersTable
      users={users}
      activatePending={false}
      deactivatePending={false}
      onEdit={vi.fn()}
      onActivate={vi.fn()}
      onDeactivate={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
}

function rowOrder(): string[] {
  return screen
    .getAllByRole("button", { name: /^Edit / })
    .map((button) => (button.getAttribute("aria-label") ?? "").replace("Edit ", ""));
}

function sortStateOf(column: "Name" | "Email" | "Role" | "Group"): string | null {
  return screen.getByRole("columnheader", { name: column }).getAttribute("aria-sort");
}

describe("UsersTable sorting", () => {
  // Finding 17-M-admin1-5: a long list gave no way to group people by name,
  // e-mail, role or group.
  it("starts unsorted, cycles asc and desc on the name header and marks aria-sort", async () => {
    const person = userEvent.setup();
    renderTable([IVANOVA, PETROVA, FEDOROVA]);
    expect(rowOrder()).toEqual(["Ivanova Alice", "Petrova Boris", "Fedorova Vera"]);

    await person.click(screen.getByRole("button", { name: "Name" }));
    expect(rowOrder()).toEqual(["Fedorova Vera", "Ivanova Alice", "Petrova Boris"]);
    expect(sortStateOf("Name")).toBe("ascending");

    await person.click(screen.getByRole("button", { name: "Name" }));
    expect(rowOrder()).toEqual(["Petrova Boris", "Ivanova Alice", "Fedorova Vera"]);
    expect(sortStateOf("Name")).toBe("descending");
    expect(sortStateOf("Role")).toBe("none");
  });

  it("orders by the translated role label and the group the table shows", async () => {
    const person = userEvent.setup();
    renderTable([FEDOROVA, PETROVA, IVANOVA]);

    await person.click(screen.getByRole("button", { name: "Role" }));
    expect(rowOrder()).toEqual(["Ivanova Alice", "Petrova Boris", "Fedorova Vera"]);

    await person.click(screen.getByRole("button", { name: "Group" }));
    expect(rowOrder()).toEqual(["Ivanova Alice", "Petrova Boris", "Fedorova Vera"]);
    expect(sortStateOf("Group")).toBe("ascending");
    expect(sortStateOf("Role")).toBe("none");
  });

  it("orders by e-mail and leaves the unsorted order untouched when another column wins", async () => {
    const person = userEvent.setup();
    renderTable([PETROVA, IVANOVA, FEDOROVA]);

    await person.click(screen.getByRole("button", { name: "Email" }));
    expect(rowOrder()).toEqual(["Fedorova Vera", "Ivanova Alice", "Petrova Boris"]);

    await person.click(screen.getByRole("button", { name: "Name" }));
    expect(sortStateOf("Email")).toBe("none");
    expect(sortStateOf("Name")).toBe("ascending");
  });
});

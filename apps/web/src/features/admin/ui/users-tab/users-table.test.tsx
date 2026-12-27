import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { readPackageStyleSource } from "../../../../test-utils/package-style-source";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { UsersTable } from "./users-table";

const THEME_CSS = readPackageStyleSource();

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
  it("keeps Edit and the menu on one 32px line inside a 49px row", () => {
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
      expect(control.closest("td")).toHaveClass("sm:py-2", "sm:align-middle");
    }
    for (const cell of within(row).getAllByRole("cell")) {
      expect(cell).toHaveClass("sm:align-middle");
    }
    expect(edit.parentElement).toHaveClass("lg:flex-nowrap", "gap-2");
    expect(edit.parentElement).not.toHaveClass("sm:flex-nowrap");
    expect(within(row).queryByRole("button", { name: /Deactivate/ })).not.toBeInTheDocument();
  });
});

describe("UsersTable responsive rows", () => {
  it("fits the short phone role beside the name and retains its full accessible label", () => {
    render(
      <I18nProvider initialLocale="ru">
        <UsersTable
          users={[{ ...USER, role: "admin", isActive: true }]}
          activatePending={false}
          deactivatePending={false}
          onEdit={vi.fn()}
          onActivate={vi.fn()}
          onDeactivate={vi.fn()}
          onDelete={vi.fn()}
        />
      </I18nProvider>,
    );
    expect(screen.getByText("Админ")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Админ")).toHaveClass("sm:hidden");
    expect(screen.getByText("Администратор")).toHaveClass("max-sm:sr-only");
  });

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

    expect(row).toHaveClass("grid", "grid-rows-[auto_auto]", "sm:table-row");
    expect(within(row).getByText(USER.email).closest("td")).toHaveClass("hidden", "sm:table-cell");
    expect(within(row).getByText(USER.department).closest("td")).toHaveClass("row-start-2");
    expect(row).not.toHaveClass("opacity-60");
    const record = within(row);
    expect(record.getByText("inactive")).toBeInTheDocument();
    for (const label of ["Email", "Role", "Group", "Position"]) {
      expect(record.getByText(label)).toHaveClass("sr-only", "sm:hidden");
    }
    expect(record.getByText(USER.email)).toHaveTextContent(USER.email);
    expect(record.getByText(USER.department)).toBeInTheDocument();
    expect(record.getByText("Engineering Team Lead")).toBeInTheDocument();
    const details = record.getByRole("button", { name: "Details and actions for Ivanova Alice" });
    expect(details).toHaveAttribute("aria-expanded", "false");
    expect(details).toHaveClass("after:inset-0");
    details.focus();
    await user.keyboard("{Enter}");
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(details).not.toHaveClass("after:inset-0");
    expect(record.getByText(USER.email).closest("td")).toHaveClass("block", "sm:table-cell");
    await user.click(record.getByRole("button", { name: "Edit Ivanova Alice" }));
    expect(onEdit).toHaveBeenCalledWith(USER);
    await user.click(record.getByRole("button", { name: "More actions for Ivanova Alice" }));
    await user.click(screen.getByRole("menuitem", { name: "Activate Ivanova Alice" }));
    expect(onActivate).toHaveBeenCalledWith(USER);
    await user.click(record.getByRole("button", { name: "More actions for Ivanova Alice" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(USER, expect.any(HTMLButtonElement));
  });

  it("keeps the column header sticky on wide screens with sortable columns", () => {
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

    const header = screen.getByRole("columnheader", { name: "Name" }).closest("thead");
    if (!(header instanceof HTMLElement)) throw new TypeError("Users header missing");
    expect(header).toHaveClass("sticky", "top-0", "z-10", "max-sm:hidden");
    // Name, E-mail, Role and Group sort; Position and Actions are plain text.
    expect(within(header).getAllByRole("button")).toHaveLength(4);
    for (const name of ["Name", "Email", "Role", "Group"]) {
      expect(screen.getByRole("columnheader", { name })).toHaveAttribute("aria-sort", "none");
    }
    expect(screen.getByRole("columnheader", { name: "Position" })).not.toHaveAttribute("aria-sort");
    expect(screen.getByRole("columnheader", { name: "Actions" })).not.toHaveAttribute("aria-sort");
    const region = screen.getByRole("region", { name: "Users" });
    expect(region).toHaveClass("sm:max-h-[70dvh]", "sm:overflow-auto");
    expect(region).not.toHaveClass("sm:overflow-visible");

    const actionHeader = screen.getByRole("columnheader", { name: "Actions" });
    expect(actionHeader).toHaveClass(
      "sm:sticky",
      "sm:right-0",
      "sm:z-20",
      "sm:shadow-pinned-column",
      "sm:bg-background",
    );
    expect(screen.getByRole("columnheader", { name: "Name" })).not.toHaveClass("sm:sticky");
    const actionCell = screen
      .getByRole("button", { name: "More actions for Ivanova Alice" })
      .closest("td");
    if (!(actionCell instanceof HTMLElement)) throw new TypeError("Action cell missing");
    expect(actionCell).toHaveClass(
      "sm:sticky",
      "sm:right-0",
      "sm:bg-card",
      "sm:shadow-pinned-column",
      "sm:group-hover/row:bg-[var(--color-surface-hover)]",
    );
    expect(actionCell.className).toContain("sm:group-has-[[data-state=open]]/row:bg-[");
    // Below lg the columns tighten and the actions wrap, clear of the pin.
    expect(actionCell).toHaveClass("sm:max-lg:px-1.5");
    expect(actionCell).toHaveClass("sm:max-md:static", "sm:max-md:shadow-none");
    expect(actionHeader).toHaveClass("sm:max-md:static", "sm:max-md:shadow-none");
    expect(screen.getByText(USER.email)).toContainHTML("<wbr>");
    // The row group is named, so that a `group-hover` inside a cell answers to
    // its own wrapper and not to the whole row.
    expect(actionCell.closest("tr")).toHaveClass("group/row");
    expect(actionCell.closest("tr")).not.toHaveClass("group");
    // A collapsed cell border stays behind when the cell sticks, so the edge of
    // the pinned column is an inset shadow from the theme, on cells and heading.
    expect(actionCell.closest("tbody")).toHaveClass("sm:[&_button]:scroll-mt-16");
    expect(actionCell).not.toHaveClass("sm:border-l");
    expect(THEME_CSS).toMatch(/--shadow-pinned-column:\s*inset 1px 0 0 var\(--color-border\);/u);
  });

  it.each(["no-address", "ends-with@"])("shows %s as it is, without a break point", (email) => {
    render(
      <UsersTable
        users={[{ ...USER, email }]}
        activatePending={false}
        deactivatePending={false}
        onEdit={vi.fn()}
        onActivate={vi.fn()}
        onDeactivate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText(email)).not.toContainHTML("<wbr>");
  });

  it("shows a dash for an empty position from sm up without a phone card row", () => {
    render(
      <UsersTable
        users={[{ ...USER, position: null }]}
        activatePending={false}
        deactivatePending={false}
        onEdit={vi.fn()}
        onActivate={vi.fn()}
        onDeactivate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const emptyPosition = screen.getByTestId("users-empty-position-cell");
    expect(emptyPosition).toHaveTextContent("—");
    expect(emptyPosition).toHaveClass("hidden", "sm:table-cell");
    const row = screen.getByText("Ivanova A.").closest("tr");
    if (!(row instanceof HTMLElement)) throw new TypeError("User row missing");
    expect(within(row).queryByText("Position")).not.toBeInTheDocument();
    expect(screen.getByText("Platform Engineering")).toBeInTheDocument();
  });
});

it("keeps the full group and position accessible and limits their width from a tablet up", () => {
  const position = "Senior engineer for international customer support and platform integrations";
  const department =
    "Platform engineering, integrations and customer support for international teams";
  render(
    <UsersTable
      users={[{ ...USER, department, position }]}
      activatePending={false}
      deactivatePending={false}
      onEdit={vi.fn()}
      onActivate={vi.fn()}
      onDeactivate={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  const group = screen.getByText(department);
  const job = screen.getByText(position);
  expect(job).toHaveAttribute("title", position);
  expect(job).toHaveClass("lg:truncate", "sm:max-w-40");
  expect(job).not.toHaveClass("truncate");
  expect(group).toHaveAttribute("title", department);
  expect(group).toHaveClass("lg:truncate", "sm:max-w-40");
  expect(group).not.toHaveClass("truncate");
  // `anywhere` lets the column shrink to one letter, and an ordinary word then breaks in the middle.
  for (const text of [job, group]) {
    expect(text.closest("td")).toHaveClass("break-words");
    expect(text.className).not.toContain("overflow-wrap:anywhere");
  }
  expect(screen.getByRole("cell", { name: new RegExp(department, "u") })).toContainElement(group);
  expect(screen.getByText(USER.email).closest("td")).toHaveClass("xl:whitespace-nowrap");
});

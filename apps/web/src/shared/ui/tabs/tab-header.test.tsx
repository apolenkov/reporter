import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { TabCountParts, TabFilter, TabHeader, TabPrimaryButton, TabSearch } from "./tab-header";

function FilteredHeader() {
  return (
    <TabHeader
      title="Users"
      count="13 users"
      filters={
        <>
          <TabFilter
            value="all"
            onChange={() => undefined}
            options={[{ value: "all", label: "All roles" }]}
            ariaLabel="Filter by role"
          />
          <TabFilter
            value="active"
            onChange={() => undefined}
            options={[{ value: "active", label: "Active" }]}
            ariaLabel="Filter by status"
          />
        </>
      }
      filtersActiveCount={2}
      search={<TabSearch value="" onChange={() => undefined} placeholder="Search users…" />}
      actions={
        <TabPrimaryButton label="Add user" ariaLabel="Add new user" onClick={() => undefined} />
      }
    />
  );
}

describe("TabHeader composition", () => {
  it("keeps title, counter and primary action above filters and search", () => {
    render(<FilteredHeader />);

    const header = screen.getByTestId("users-tab-header");
    const title = within(header).getByRole("heading", { name: "Users" });
    const count = within(header).getByText("13 users");
    const add = within(header).getByRole("button", { name: "Add new user" });
    const firstRow = title.closest("div")?.parentElement?.parentElement;

    expect(firstRow).toContainElement(count);
    expect(firstRow).toContainElement(add);
    expect(firstRow).not.toContainElement(screen.getByRole("searchbox"));
    expect(header).not.toHaveClass("xl:flex-row");

    const secondRow = screen.getByRole("searchbox").parentElement?.parentElement;
    expect(secondRow).toContainElement(screen.getByRole("combobox", { name: "Filter by role" }));
    expect(secondRow).toContainElement(screen.getByRole("combobox", { name: "Filter by status" }));
  });

  it("lets the counter text wrap inside its pill instead of overflowing it", () => {
    render(
      <TabHeader
        title="Products"
        count={<TabCountParts parts={["Active: 15", "archived: 3"]} />}
      />,
    );

    const pill = screen.getByText("Active: 15").parentElement;
    expect(pill).toHaveClass("flex-wrap", "max-w-full");
    expect(pill).not.toHaveClass("whitespace-nowrap");
    expect(screen.getByText("Active: 15")).not.toHaveClass("whitespace-nowrap");
    expect(screen.getByText("archived: 3")).not.toHaveClass("whitespace-nowrap");
  });

  it("allows a single-text counter to wrap inside its pill", () => {
    render(<TabHeader title="Users" count="13 users" />);

    const count = screen.getByText("13 users");
    expect(count).not.toHaveClass("whitespace-nowrap");
    expect(count.parentElement).toHaveClass("max-w-full", "flex-wrap");
  });

  it("wraps the phone action before the counter and description", () => {
    render(
      <TabHeader
        title="Users"
        description="Manage group members and their roles."
        count="13 users"
        actions={
          <TabPrimaryButton label="Add user" ariaLabel="Add new user" onClick={() => undefined} />
        }
      />,
    );

    const title = screen.getByRole("heading", { name: "Users" });
    const add = screen.getByRole("button", { name: "Add new user" });
    const count = screen.getByText("13 users").parentElement;
    const description = screen.getByText("Manage group members and their roles.");
    const row = title.parentElement?.parentElement?.parentElement;
    expect(row).toHaveClass("flex", "flex-wrap", "sm:items-start", "sm:justify-between");
    expect(title).toHaveClass("min-w-0", "break-words");
    expect(title).not.toHaveClass("hyphens-auto");
    expect(add.parentElement).toHaveClass("max-sm:max-w-full", "flex-wrap");
    expect(count?.parentElement).toHaveClass("max-sm:basis-full", "max-sm:order-1", "sm:contents");
    expect(description).toHaveClass("max-sm:order-2", "max-sm:basis-full");
  });

  it("puts search and the filters button in one phone row above the filter panel", async () => {
    const user = userEvent.setup();
    render(<FilteredHeader />);

    const search = screen.getByRole("searchbox");
    const toggle = screen.getByRole("button", { name: "Filters (2)" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveClass("sm:hidden", "shrink-0", "whitespace-nowrap");
    expect(toggle).not.toHaveClass("w-full");
    expect(toggle.parentElement).toHaveClass("flex", "flex-wrap", "items-center");
    expect(toggle.parentElement).not.toHaveClass("flex-col");
    expect(toggle.parentElement).toContainElement(search);
    expect(search.parentElement).toHaveClass(
      "min-w-0",
      "grow",
      "basis-56",
      "sm:w-auto",
      "sm:flex-none",
    );

    const panel = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    if (!(panel instanceof HTMLElement)) throw new TypeError("Filter panel missing");
    expect(panel).toHaveClass("hidden", "sm:flex");
    expect(panel).not.toHaveClass("order-2");
    expect(panel).toContainElement(screen.getByRole("combobox", { name: "Filter by role" }));
    expect(toggle.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel).toHaveClass("flex");
    expect(panel).not.toHaveClass("hidden");
  });
});

describe("TabPrimaryButton", () => {
  it("keeps a visible phone action and the full accessible name", () => {
    render(
      <TabPrimaryButton label="Add user" ariaLabel="Add new user" onClick={() => undefined} />,
    );

    const button = screen.getByRole("button", { name: "Add new user" });
    expect(button).toHaveTextContent("Add user");
    expect(within(button).getByText("Add user")).not.toHaveClass("max-sm:hidden");
  });

  it("shows the short phone action and the full label from sm", () => {
    render(
      <TabPrimaryButton
        label="Add user"
        phoneLabel="Add"
        ariaLabel="Add new user"
        onClick={() => undefined}
      />,
    );
    const button = screen.getByRole("button", { name: "Add new user" });
    expect(within(button).getByText("Add")).toHaveClass("sm:hidden");
    expect(within(button).getByText("Add user")).toHaveClass("hidden", "sm:inline");
  });
});

describe("TabHeader description measure", () => {
  it("caps the description at 65ch", () => {
    render(
      <TabHeader
        title="Products"
        description="A long description line that must not stretch across the whole admin viewport on wide screens."
      />,
    );

    expect(screen.getByText(/A long description line/)).toHaveClass("max-w-[65ch]");
  });
});

describe("TabSearch caption", () => {
  it("names the field by its visible label instead of an aria-label", () => {
    render(
      <TabSearch
        value=""
        onChange={() => undefined}
        label="Filter this list"
        placeholder="Product name…"
      />,
    );

    const field = screen.getByRole("searchbox", { name: "Filter this list" });
    expect(field).not.toHaveAttribute("aria-label");
  });

  it("uses Russian default placeholders and aria-labels when locale is ru", () => {
    render(
      <I18nProvider initialLocale="ru">
        <TabSearch value="" onChange={() => undefined} />
        <TabFilter
          value="all"
          onChange={() => undefined}
          options={[{ value: "all", label: "Все" }]}
        />
      </I18nProvider>,
    );

    const search = screen.getByRole("searchbox", { name: "Поиск" });
    expect(search).toHaveAttribute("placeholder", "Поиск…");
    expect(screen.getByRole("combobox", { name: "Фильтр" })).toBeInTheDocument();
  });

  it("caps a filter selector so a long option ends with an ellipsis", () => {
    render(
      <TabFilter
        value="all"
        onChange={() => undefined}
        options={[
          { value: "all", label: "All groups, including archived and pending review" },
          { value: "a", label: "A" },
        ]}
        ariaLabel="Filter by group"
      />,
    );

    expect(screen.getByRole("combobox", { name: "Filter by group" })).toHaveClass(
      "min-w-0",
      "max-w-full",
      "truncate",
      "sm:w-auto",
      "sm:max-w-56",
    );
  });

  it("shows a visible caption for a labelled filter and names the field by it", () => {
    render(
      <TabFilter
        value="pdf-export"
        onChange={() => undefined}
        options={[{ value: "pdf-export", label: "PDF export" }]}
        label="Queue"
      />,
    );

    expect(screen.getByText("Queue")).toBeInTheDocument();
    const field = screen.getByRole("combobox", { name: "Queue" });
    expect(field).not.toHaveAttribute("aria-label");
  });

  it("passes maxLength through to the search input", () => {
    render(<TabSearch value="" onChange={() => undefined} maxLength={100} />);

    expect(screen.getByRole("searchbox")).toHaveAttribute("maxlength", "100");
  });
});

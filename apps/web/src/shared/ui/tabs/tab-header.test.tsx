import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { TabFilter, TabHeader, TabSearch } from "./tab-header";

describe("TabHeader responsive composition", () => {
  it("keeps content stacked and actions wrappable below xl", () => {
    render(
      <TabHeader
        title="Products"
        search={<input aria-label="Search products" />}
        actions={<button type="button">Add product</button>}
      />,
    );

    const header = screen.getByTestId("products-tab-header");
    const actionGroup = screen.getByRole("button", {
      name: "Add product",
    }).parentElement;

    expect(header).toHaveClass("flex-col", "xl:flex-row");
    expect(header).not.toHaveClass("sm:flex-row");
    expect(actionGroup).toHaveClass("flex-wrap", "max-sm:grid-cols-1", "xl:flex-nowrap");
    expect(actionGroup).not.toHaveClass("sm:flex-nowrap");
  });

  it("caps the description measure at 65ch (R18)", () => {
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
});

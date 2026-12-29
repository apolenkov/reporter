// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ParentPicker } from "./parent-picker";

const PRODUCT = {
  id: "p1",
  name: "CRM",
  overallStatus: "on-track",
  stages: [],
} as const;

describe("ParentPicker", () => {
  it("locks a single weekly object without a type heading", () => {
    render(
      <ParentPicker
        id="parent"
        value={{ kind: "activity", id: "activity-1" }}
        products={[]}
        activities={[{ id: "activity-1", name: "Jira triage duty" }]}
        onChange={vi.fn()}
      />,
    );

    expect(document.querySelector('optgroup[label="Products"]')).not.toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Report object" })).toBeDisabled();
  });

  it("renders an explicit selectable placeholder for an unresolved parent", () => {
    render(
      <ParentPicker
        id="parent"
        value={{ kind: "unresolved" }}
        products={[PRODUCT]}
        activities={[{ id: "a1", name: "Jira triage duty" }]}
        onChange={vi.fn()}
      />,
    );

    const select = screen.getByRole("combobox", { name: "Report object" });
    expect(select).toBeEnabled();
    expect(screen.getByRole("option", { name: "Select an object…" })).toBeDisabled();
    expect(select).toHaveValue("unresolved:");
  });

  it("disables the picker when an unresolved parent has no options at all", () => {
    render(
      <ParentPicker
        id="parent"
        value={{ kind: "unresolved" }}
        products={[]}
        activities={[]}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Report object" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "Select an object…" })).toBeDisabled();
  });

  it("does not coerce a malformed option value into a product parent", () => {
    const onChange = vi.fn();
    render(
      <ParentPicker
        id="parent"
        value={{ kind: "product", id: PRODUCT.id }}
        products={[PRODUCT]}
        activities={[{ id: "a1", name: "Jira triage duty" }]}
        onChange={onChange}
      />,
    );

    const select = screen.getByRole("combobox", { name: "Report object" });
    // A value whose id is not in the option list must not fabricate a parent.
    fireEvent.change(select, { target: { value: "product:no-such-product" } });
    expect(onChange).toHaveBeenCalledWith({ kind: "unresolved" });

    fireEvent.change(select, { target: { value: "bogus:value" } });
    expect(onChange).toHaveBeenLastCalledWith({ kind: "unresolved" });
  });
});

it("orders one list across both sources and retains the selected identity", () => {
  const onChange = vi.fn();
  render(
    <ParentPicker
      id="parent"
      value={{ kind: "product", id: "p1" }}
      products={[PRODUCT]}
      activities={[
        { id: "a2", name: "Zeta" },
        { id: "a1", name: "Accounts" },
      ]}
      onChange={onChange}
    />,
  );
  const picker = screen.getByRole("combobox", { name: "Report object" });
  expect(screen.queryByRole("group")).not.toBeInTheDocument();
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Accounts",
    "CRM",
    "Zeta",
  ]);
  fireEvent.change(picker, { target: { value: "activity:a1" } });
  expect(onChange).toHaveBeenCalledWith({ kind: "activity", id: "a1" });
});

it("orders both modes together and keeps equal names individually selectable", () => {
  const onChange = vi.fn();
  render(
    <ParentPicker
      id="parent"
      products={[PRODUCT]}
      activities={[
        { id: "w", name: "CRM" },
        { id: "a", name: "Alerts" },
      ]}
      value={{ kind: "product", id: PRODUCT.id }}
      onChange={onChange}
    />,
  );
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Alerts",
    "CRM (by stage)",
    "CRM (weekly)",
  ]);
  expect(screen.queryByRole("group")).toBeNull();
  fireEvent.change(screen.getByLabelText("Report object"), { target: { value: "activity:w" } });
  expect(onChange).toHaveBeenCalledWith({ kind: "activity", id: "w" });
});

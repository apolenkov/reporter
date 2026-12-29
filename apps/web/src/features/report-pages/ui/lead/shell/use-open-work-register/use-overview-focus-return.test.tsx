import { act, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { HintTooltip } from "../../../../../../shared/ui/report-shell/reason-tooltip";
import { type OverviewCreatedFocus, useOverviewFocusReturn } from "./use-overview-focus-return";

function createdMark() {
  const created: { current: OverviewCreatedFocus | null } = { current: null };
  const takeCreated = () => {
    const taken = created.current;
    created.current = null;
    return taken;
  };
  return { created, marks: { takeCreated } };
}

it("restores focus without opening a hint until the next keyboard visit", async () => {
  render(
    <main>
      <HintTooltip content="Edit entry" openOnClick={false}>
        <button data-overview-focus="details:current:item">Edit</button>
      </HintTooltip>
      <button>Save</button>
    </main>,
  );
  const hook = renderHook(({ open }) => useOverviewFocusReturn(open), {
    initialProps: { open: false },
  });
  const edit = screen.getByRole("button", { name: "Edit" });
  const save = screen.getByRole("button", { name: "Save" });
  const matches = edit.matches.bind(edit);
  vi.spyOn(edit, "matches").mockImplementation((selector) =>
    selector === ":focus-visible" ? true : matches(selector),
  );
  act(() => {
    hook.result.current("details:current:item");
  });
  hook.rerender({ open: true });
  save.focus();
  hook.rerender({ open: false });
  expect(edit).toHaveFocus();
  expect(screen.queryByRole("tooltip")).toBeNull();
  act(() => {
    save.focus();
  });
  act(() => {
    edit.focus();
  });
  const hint = await screen.findByRole("tooltip");
  expect(hint).toHaveTextContent("Edit entry");
  expect(screen.getByRole("main")).toContainElement(hint);
});

describe("overview created-item focus", () => {
  it("focuses the created item's visible control ahead of the opener", () => {
    render(
      <>
        <button data-overview-focus="add:product:p:row:r:cell:current">Add</button>
        <button data-overview-focus="title:current:new-stable">Edit item: New</button>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    const { created, marks } = createdMark();
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open, marks), {
      initialProps: { open: false },
    });
    screen.getByRole("button", { name: "Add" }).focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    created.current = { identity: "new-stable", week: "current" };
    hook.rerender({ open: false });
    expect(screen.getByRole("button", { name: "Edit item: New" })).toHaveFocus();
    expect(created.current).toBeNull();
  });

  it("skips a hidden responsive copy of the created item's control", () => {
    render(
      <>
        <button data-overview-focus="add:product:p:row:r:cell:current">Add</button>
        <button data-overview-focus="title:current:new-stable" style={{ display: "none" }}>
          Hidden copy
        </button>
        <button data-overview-focus="title:current:new-stable">Visible copy</button>
      </>,
    );
    const { created, marks } = createdMark();
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open, marks), {
      initialProps: { open: false },
    });
    screen.getByRole("button", { name: "Add" }).focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    created.current = { identity: "new-stable", week: "current" };
    hook.rerender({ open: false });
    expect(screen.getByRole("button", { name: "Visible copy" })).toHaveFocus();
  });

  it("never takes a control of another week for the created item", () => {
    render(
      <>
        <button data-overview-focus="add:product:p:row:r:cell:current">Add</button>
        <button data-overview-focus="title:next:new-stable">Next copy</button>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    const { created, marks } = createdMark();
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open, marks), {
      initialProps: { open: false },
    });
    screen.getByRole("button", { name: "Add" }).focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    created.current = { identity: "new-stable", week: "current" };
    hook.rerender({ open: false });
    expect(screen.getByRole("button", { name: "Add" })).toHaveFocus();
  });

  it("returns to the opener when the created item's control is not rendered", () => {
    render(
      <>
        <button data-overview-focus="add:product:p:row:r:cell:current">Add</button>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    const { created, marks } = createdMark();
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open, marks), {
      initialProps: { open: false },
    });
    screen.getByRole("button", { name: "Add" }).focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    created.current = { identity: "missing-stable", week: "current" };
    hook.rerender({ open: false });
    expect(screen.getByRole("button", { name: "Add" })).toHaveFocus();
  });

  it("returns to the heading when neither the created item nor the opener is rendered", () => {
    const page = render(
      <>
        <button data-overview-focus="add:product:p:row:r:cell:current">Add</button>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    const { created, marks } = createdMark();
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open, marks), {
      initialProps: { open: false },
    });
    screen.getByRole("button", { name: "Add" }).focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    page.rerender(
      <h2 tabIndex={-1} data-overview-focus-heading>
        Report
      </h2>,
    );
    created.current = { identity: "missing-stable", week: "current" };
    hook.rerender({ open: false });
    expect(screen.getByRole("heading")).toHaveFocus();
  });

  it("never lands on another unit's Add when the created item and opener are gone", () => {
    const page = render(
      <>
        <button data-overview-focus="add:product:p:row:r:cell:current">Add</button>
        <button data-overview-focus="add:product:q:row:s:cell:current">Other unit Add</button>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    const { created, marks } = createdMark();
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open, marks), {
      initialProps: { open: false },
    });
    screen.getByRole("button", { name: "Add" }).focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    page.rerender(
      <>
        <button data-overview-focus="add:product:q:row:s:cell:current">Other unit Add</button>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    created.current = { identity: "missing-stable", week: "current" };
    hook.rerender({ open: false });
    expect(screen.getByRole("heading")).toHaveFocus();
  });
});

describe("overview focus recovery", () => {
  it("uses the heading when the surviving lineage is in a hidden mobile column", () => {
    const page = render(<button data-overview-focus="resolve:next:stable">Resolve</button>);
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open), {
      initialProps: { open: false },
    });
    screen.getByRole("button").focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    page.rerender(
      <>
        <div style={{ display: "none" }}>
          <button data-overview-focus="edit:current:stable">Edit</button>
        </div>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    hook.rerender({ open: false });
    expect(screen.getByRole("heading")).toHaveFocus();
  });
  it("skips an origin inside a closed disclosure and falls back by identity", () => {
    render(
      <>
        <details>
          <summary>More actions</summary>
          <button data-overview-focus="move:current:stable">Move</button>
        </details>
        <button data-overview-focus="edit:current:stable">Update progress</button>
        <h2 tabIndex={-1} data-overview-focus-heading>
          Report
        </h2>
      </>,
    );
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open), {
      initialProps: { open: false },
    });
    screen.getByRole("button", { name: "Move" }).focus();
    act(() => {
      hook.result.current();
    });
    hook.rerender({ open: true });
    // The disclosure closed when the editor opened: the exact origin key now
    // belongs to a hidden control, so the visible same-item button wins.
    hook.rerender({ open: false });
    expect(screen.getByRole("button", { name: "Update progress" })).toHaveFocus();
  });
  it("returns to the report heading after closing a composer retained across navigation", () => {
    render(
      <h2 tabIndex={-1} data-overview-focus-heading>
        Report
      </h2>,
    );
    const hook = renderHook(({ open }) => useOverviewFocusReturn(open), {
      initialProps: { open: true },
    });
    hook.rerender({ open: false });
    expect(screen.getByRole("heading")).toHaveFocus();
  });
  it.each([true, false])(
    "restores a surviving lineage target or heading (lineage: %s)",
    (survives) => {
      const page = render(
        <>
          <button data-overview-focus="resolve:next:stable">Resolve</button>
          <h2 tabIndex={-1} data-overview-focus-heading>
            Report
          </h2>
        </>,
      );
      const hook = renderHook(({ open }) => useOverviewFocusReturn(open), {
        initialProps: { open: false },
      });
      screen.getByRole("button", { name: "Resolve" }).focus();
      act(() => {
        hook.result.current();
      });
      hook.rerender({ open: true });
      page.rerender(
        <>
          {survives ? <button data-overview-focus="edit:current:stable">Edit</button> : null}
          <h2 tabIndex={-1} data-overview-focus-heading>
            Report
          </h2>
        </>,
      );
      hook.rerender({ open: false });
      expect(screen.getByRole(survives ? "button" : "heading")).toHaveFocus();
    },
  );
});

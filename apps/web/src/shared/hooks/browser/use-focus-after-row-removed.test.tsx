// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { useFocusAfterRowRemoved } from "./use-focus-after-row-removed";

function Rows({ rows }: { readonly rows: readonly string[] }) {
  const listRef = useFocusAfterRowRemoved<HTMLUListElement>(rows.length);
  return (
    <ul ref={listRef} tabIndex={-1} aria-label="Rows">
      {rows.map((name) => (
        <li key={name}>
          <button type="button">{name}</button>
        </li>
      ))}
    </ul>
  );
}

describe("useFocusAfterRowRemoved", () => {
  it("moves focus to the container when the focused row disappears", async () => {
    const { rerender } = render(<Rows rows={["Ada", "Grace"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Ada" }));

    rerender(<Rows rows={["Grace"]} />);

    expect(screen.getByRole("list", { name: "Rows" })).toHaveFocus();
  });

  it("leaves focus on a surviving row when another row disappears", async () => {
    const { rerender } = render(<Rows rows={["Ada", "Grace"]} />);
    const grace = screen.getByRole("button", { name: "Grace" });
    await userEvent.click(grace);

    rerender(<Rows rows={["Grace"]} />);

    expect(grace).toHaveFocus();
  });

  it("leaves focus alone when a row is removed and focus was never inside", async () => {
    const { rerender } = render(
      <>
        <button type="button">Elsewhere</button>
        <Rows rows={["Ada", "Grace"]} />
      </>,
    );
    // Focus was only ever on a control outside the list, then lands on body.
    await userEvent.click(screen.getByRole("button", { name: "Elsewhere" }));
    screen.getByRole("button", { name: "Elsewhere" }).blur();
    expect(document.body).toHaveFocus();

    rerender(
      <>
        <button type="button">Elsewhere</button>
        <Rows rows={["Grace"]} />
      </>,
    );

    expect(document.body).toHaveFocus();
  });

  it("leaves focus alone after the user clicked away from the list", async () => {
    const { rerender } = render(
      <>
        <p>Page text</p>
        <Rows rows={["Ada", "Grace"]} />
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Ada" }));
    // A click on plain page text blurs to body without any focusin.
    await userEvent.click(screen.getByText("Page text"));
    screen.getByRole("button", { name: "Ada" }).blur();
    expect(document.body).toHaveFocus();

    rerender(
      <>
        <p>Page text</p>
        <Rows rows={["Grace"]} />
      </>,
    );

    expect(document.body).toHaveFocus();
  });

  it.each([
    ["Ada", "Rows"],
    ["Elsewhere", undefined],
  ])("remembers where the user opened a window from (%s)", async (opener, landing) => {
    const page = (rows: readonly string[], open: boolean) => (
      <>
        <button type="button">Elsewhere</button>
        <Rows rows={rows} />
        {open ? (
          <div role="dialog" aria-label="Window">
            <input aria-label="Reason" />
          </div>
        ) : null}
      </>
    );
    const { rerender } = render(page(["Ada", "Grace"], true));
    await userEvent.click(screen.getByRole("button", { name: opener }));
    await userEvent.type(screen.getByLabelText("Reason"), "Fix");

    rerender(page(["Grace"], false));

    if (landing) expect(screen.getByRole("list", { name: landing })).toHaveFocus();
    else expect(document.body).toHaveFocus();
  });

  it("does not steal focus when a row is added", () => {
    const { rerender } = render(<Rows rows={["Ada"]} />);

    rerender(<Rows rows={["Ada", "Grace"]} />);

    expect(document.body).toHaveFocus();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { useDialogFocus } from "./use-dialog-focus";

function Popup({ label, children }: { readonly label: string; readonly children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useDialogFocus({
    open,
    onClose: () => {
      setOpen(false);
    },
    triggerRef,
  });
  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        onClick={() => {
          setOpen(true);
        }}
      >
        {label}
      </button>
      {open ? (
        <div>
          <p>{label} list</p>
          <input aria-label={`${label} filter`} />
          {children}
        </div>
      ) : null}
    </>
  );
}

describe("useDialogFocus", () => {
  it("leaves focus on the trigger while open and returns it on Escape", async () => {
    const user = userEvent.setup();
    render(<Popup label="Period" />);
    const trigger = screen.getByRole("button", { name: "Period" });

    await user.click(trigger);
    expect(trigger).toHaveFocus();
    await user.click(screen.getByLabelText("Period filter"));
    await user.keyboard("{Escape}");

    expect(screen.queryByText("Period list")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("ignores an Escape already claimed by an earlier keyboard owner", async () => {
    const user = userEvent.setup();
    render(<Popup label="Period" />);
    await user.click(screen.getByRole("button", { name: "Period" }));
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    event.preventDefault();

    document.dispatchEvent(event);

    expect(screen.getByText("Period list")).toBeVisible();
  });

  it("gives the popup opened last the first Escape", async () => {
    const user = userEvent.setup();
    render(
      <Popup label="Outer">
        <Popup label="Inner" />
      </Popup>,
    );
    await user.click(screen.getByRole("button", { name: "Outer" }));
    await user.click(screen.getByRole("button", { name: "Inner" }));

    await user.keyboard("{Escape}");
    expect(screen.queryByText("Inner list")).not.toBeInTheDocument();
    expect(screen.getByText("Outer list")).toBeVisible();

    await user.keyboard("{Escape}");
    expect(screen.queryByText("Outer list")).not.toBeInTheDocument();
  });

  it("stays open when Escape is pressed inside a modal window above it", async () => {
    const user = userEvent.setup();
    const onKeyDown = vi.fn();
    render(
      <>
        <Popup label="Period" />
        <div role="dialog" aria-modal="true" aria-label="Window">
          <input aria-label="Window field" onKeyDown={onKeyDown} />
        </div>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Period" }));

    fireEvent.keyDown(screen.getByLabelText("Window field"), { key: "Escape" });

    expect(onKeyDown).toHaveBeenCalledOnce();
    expect(screen.getByText("Period list")).toBeVisible();
  });
});

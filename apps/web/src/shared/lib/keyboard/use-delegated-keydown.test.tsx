// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { useDelegatedKeydown } from "./use-delegated-keydown";

function DelegationProbe({ onKey }: { readonly onKey: (event: KeyboardEvent) => void }) {
  const container = useRef<HTMLDivElement>(null);
  useDelegatedKeydown(container, onKey);
  return (
    <div ref={container}>
      <button type="button">Inside</button>
    </div>
  );
}

describe("useDelegatedKeydown", () => {
  it("hears the Escape a focused control bubbles up to its container", async () => {
    const keys: string[] = [];
    render(
      <DelegationProbe
        onKey={(event) => {
          keys.push(event.key);
        }}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Inside" }));
    await userEvent.keyboard("{Escape}");
    expect(keys).toEqual(["Escape"]);
  });

  it("hears nothing from a control outside its container", async () => {
    const onKey = vi.fn();
    render(
      <>
        <DelegationProbe onKey={onKey} />
        <button type="button">Outside</button>
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Outside" }));
    await userEvent.keyboard("{Escape}");
    expect(onKey).not.toHaveBeenCalled();
  });
});

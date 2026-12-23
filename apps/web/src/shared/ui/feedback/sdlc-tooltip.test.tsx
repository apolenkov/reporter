// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { describe, expect, it } from "vitest";

import { LockBadge } from "../report-shell/lock-badge";
import { SdlcTooltipProvider } from "./sdlc-tooltip";

function TooltipProbe() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button">Show tooltip</button>
      </TooltipTrigger>
      <TooltipContent>probe tooltip</TooltipContent>
    </Tooltip>
  );
}

function hover(element: Element) {
  fireEvent.pointerMove(element, { pointerType: "mouse" });
}

describe("SdlcTooltipProvider", () => {
  it("serves the shared tooltip on pointer hover and keyboard focus", async () => {
    render(
      <SdlcTooltipProvider>
        <TooltipProbe />
      </SdlcTooltipProvider>,
    );
    const trigger = screen.getByRole("button", { name: "Show tooltip" });

    hover(trigger);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("probe tooltip");

    fireEvent.blur(trigger);
    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    trigger.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("probe tooltip");
  });

  it("closes the shared tooltip when its trigger unmounts", async () => {
    const { rerender } = render(
      <SdlcTooltipProvider>
        <TooltipProbe />
      </SdlcTooltipProvider>,
    );
    hover(screen.getByRole("button", { name: "Show tooltip" }));
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();

    rerender(<SdlcTooltipProvider>{null}</SdlcTooltipProvider>);

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});

describe("shared tooltip anchor lifetime", () => {
  it("removes the lock badge tooltip when the hovered badge unmounts", async () => {
    const { rerender } = render(
      <SdlcTooltipProvider>
        <LockBadge authorName="Alice" />
      </SdlcTooltipProvider>,
    );
    hover(screen.getByRole("img", { name: /responsible: Alice/ }));
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();

    rerender(<SdlcTooltipProvider>{null}</SdlcTooltipProvider>);

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps another anchor's tooltip when an unrelated lock badge unmounts", async () => {
    const tree = (withBadge: boolean) => (
      <SdlcTooltipProvider>
        <TooltipProbe />
        {withBadge ? <LockBadge authorName="Alice" /> : null}
      </SdlcTooltipProvider>
    );
    const { rerender } = render(tree(true));
    hover(screen.getByRole("button", { name: "Show tooltip" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("probe tooltip");

    rerender(tree(false));

    expect(screen.getByRole("tooltip")).toHaveTextContent("probe tooltip");
  });
});

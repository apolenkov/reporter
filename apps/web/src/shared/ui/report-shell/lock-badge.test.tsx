import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { SdlcTooltipProvider } from "../feedback/sdlc-tooltip";
import { LockBadge } from "./lock-badge";

function renderBadge(): void {
  render(
    <SdlcTooltipProvider>
      <LockBadge authorName="Alice" />
    </SdlcTooltipProvider>,
  );
}

describe("LockBadge", () => {
  it("outer div has role='img'", () => {
    renderBadge();
    expect(screen.getByRole("img")).toBeInTheDocument();
  });

  it("outer div is in the tab order and keeps a single accessible name", () => {
    renderBadge();
    const img = screen.getByRole("img");
    expect(img).toHaveAttribute("tabindex", "0");
    expect(img).not.toHaveAttribute("aria-describedby");
    expect(img).toHaveAccessibleName("Read-only — responsible: Alice");
  });

  it("outer div aria-label matches /Read-only — responsible:/", () => {
    renderBadge();
    const el = screen.getByRole("img");
    expect(el).toHaveAttribute("aria-label", expect.stringMatching(/Read-only — responsible:/));
  });

  it("outer div aria-label includes the supplied authorName", () => {
    renderBadge();
    const el = screen.getByRole("img");
    expect(el).toHaveAttribute("aria-label", "Read-only — responsible: Alice");
  });

  it("uses theme-aware surface tokens for its border and background", () => {
    renderBadge();
    expect(screen.getByRole("img")).toHaveClass(
      "border-[var(--color-border)]",
      "bg-[var(--color-card)]",
    );
  });

  it("accessible name is surfaced via getByRole('img', { name })", () => {
    renderBadge();
    expect(screen.getByRole("img", { name: /Read-only — responsible:/ })).toBeInTheDocument();
  });

  it("lock-badge div receives Tab focus and opens its tooltip", async () => {
    const user = userEvent.setup();
    render(
      <SdlcTooltipProvider>
        <button>preceding</button>
        <LockBadge authorName="Alice" />
      </SdlcTooltipProvider>,
    );
    const btn = screen.getByRole("button", { name: "preceding" });
    btn.focus();
    await user.tab();
    const badge = screen.getByRole("img", { name: /Read-only — responsible:/ });
    expect(badge).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Read-only — responsible: Alice · You can't edit this card",
    );
  });

  it("opens its tooltip on touch", async () => {
    renderBadge();
    const badge = screen.getByRole("img", { name: /Read-only — responsible:/ });
    fireEvent.pointerDown(badge, { pointerType: "touch" });
    fireEvent.click(badge);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Read-only — responsible: Alice · You can't edit this card",
    );
  });

  it("hover shows the lock description beside its accessible name", async () => {
    renderBadge();
    const lockDescription = "Read-only — responsible: Alice";
    const badge = screen.getByRole("img", { name: lockDescription });

    fireEvent.pointerMove(badge, { pointerType: "mouse" });

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      `${lockDescription} · You can't edit this card`,
    );
    expect(screen.getByRole("img", { name: lockDescription })).toBeInTheDocument();
  });
});

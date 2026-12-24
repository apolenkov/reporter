import { afterEach, describe, expect, it, vi } from "vitest";

import { focusJumpTarget } from "./quick-jump-focus";

const CARD = "product:p1";

function card(body: string, head = ""): void {
  document.body.innerHTML = `<div class="overview-table">
    ${head}
    <article id="${CARD}" tabindex="-1">${body}</article>
  </div>`;
}

function field(mark: string): string {
  return `<textarea data-overview-focus="${mark}" aria-label="${mark}"></textarea>`;
}

function focusedMark(): string | undefined {
  const focused = document.activeElement;
  return focused instanceof HTMLElement ? focused.dataset.overviewFocus : undefined;
}

async function jump(week: "current" | "next"): Promise<void> {
  expect(focusJumpTarget({ id: CARD, week })).toBe(true);
  await Promise.resolve();
  await Promise.resolve();
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("focusJumpTarget", () => {
  it.each([
    ["current", `add:${CARD}`],
    ["current", `entry:${CARD}:current`],
    ["next", `add:${CARD}:next`],
    ["next", `entry:${CARD}:next`],
  ] as const)("takes a jump for the %s week to the field %s", async (week, mark) => {
    const other = week === "current" ? `add:${CARD}:next` : `add:${CARD}`;
    card(field(other) + field(mark));
    await jump(week);
    expect(focusedMark()).toBe(mark);
  });

  it("selects the week tab that hides the field", async () => {
    card(
      field(`add:${CARD}:next`),
      '<button data-overview-week-tab="next" aria-selected="false">Next</button>',
    );
    const selected = vi.fn();
    document.querySelector("[data-overview-week-tab]")?.addEventListener("focus", selected);
    await jump("next");
    expect(selected).toHaveBeenCalledOnce();
    expect(focusedMark()).toBe(`add:${CARD}:next`);
  });

  it("opens a collapsed card before it focuses the field", async () => {
    const entry = field(`add:${CARD}`);
    card(`<button aria-expanded="false" aria-controls="body">Expand</button>
      <div id="body" inert>${entry}</div>`);
    const body = document.getElementById("body");
    document.querySelector("button")?.addEventListener("click", () => {
      body?.removeAttribute("inert");
    });
    await jump("current");
    expect(body).not.toHaveAttribute("inert");
    expect(focusedMark()).toBe(`add:${CARD}`);
  });

  it("focuses a card without a new-record field itself", async () => {
    card(field("add:product:other"));
    await jump("current");
    expect(document.activeElement?.id).toBe(CARD);
  });

  it("keeps the header toggle of a report card", async () => {
    const entry = field(`add:${CARD}`);
    card(`<button id="${CARD}-toggle">Details</button>${entry}`);
    await jump("current");
    expect(document.activeElement?.id).toBe(`${CARD}-toggle`);
  });

  it("reports an absent target", () => {
    expect(focusJumpTarget({ id: CARD, week: "current" })).toBe(false);
  });
});

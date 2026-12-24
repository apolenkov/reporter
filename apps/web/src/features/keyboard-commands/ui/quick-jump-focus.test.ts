import { afterEach, describe, expect, it, vi } from "vitest";

import { awaitJumpTarget, focusJumpTarget } from "./quick-jump-focus";

const CARD = "product:p1";

function card(body: string, head = "", narrow = true): void {
  document.body.innerHTML = `<div class="overview-table" data-narrow="${String(narrow)}">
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
  vi.useRealTimers();
});

// Lets the observer and the queued focus run.
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

function renderCardThenWait(): () => void {
  vi.useFakeTimers();
  const stop = awaitJumpTarget({ id: CARD, week: "current" });
  card("");
  return stop;
}

function renderField(): void {
  document.getElementById(CARD)?.insertAdjacentHTML("beforeend", field(`add:${CARD}`));
}

describe("awaitJumpTarget", () => {
  it("waits for the field of a card that renders before its editor", async () => {
    renderCardThenWait();
    await settle();
    expect(document.activeElement).toBe(document.body);
    renderField();
    await settle();
    expect(focusedMark()).toBe(`add:${CARD}`);
  });

  it("takes the card only when the wait ends without a field", async () => {
    renderCardThenWait();
    await vi.advanceTimersByTimeAsync(4999);
    expect(document.activeElement).toBe(document.body);
    await vi.advanceTimersByTimeAsync(1);
    expect(document.activeElement?.id).toBe(CARD);
  });

  it.each(["keydown", "pointerdown"])("leaves the focus alone after a %s", async (type) => {
    renderCardThenWait();
    document.body.dispatchEvent(new Event(type, { bubbles: true }));
    renderField();
    await vi.advanceTimersByTimeAsync(5000);
    expect(document.activeElement).toBe(document.body);
  });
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
    const tab = document.querySelector<HTMLElement>("[data-overview-week-tab]");
    if (tab === null) throw new Error("The card has no week tab");
    const selected = vi.spyOn(tab, "focus");
    await jump("next");
    expect(selected).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(focusedMark()).toBe(`add:${CARD}:next`);
  });

  it("leaves the hidden week tabs of a wide table alone", async () => {
    card(
      field(`add:${CARD}:next`),
      '<button data-overview-week-tab="next" aria-selected="false">Next</button>',
      false,
    );
    const selected = vi.fn();
    document.querySelector("[data-overview-week-tab]")?.addEventListener("focus", selected);
    await jump("next");
    expect(selected).not.toHaveBeenCalled();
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

import { revealAndFocus } from "../../../shared/ui/feedback/reveal-and-focus";

const TARGET_WAIT_MS = 5000;
// A lead's product card, the one target that holds new-record fields.
const PRODUCT_CARD = "product:";

export interface JumpFocus {
  readonly id: string;
  readonly week: "current" | "next";
}

// A unit's new-record field carries one mark as an empty line and another once typed into.
function newRecordField(target: HTMLElement, { id, week }: JumpFocus): HTMLElement | undefined {
  const marks =
    week === "current"
      ? [`add:${id}`, `entry:${id}:current`]
      : [`add:${id}:next`, `entry:${id}:next`];
  return Array.from(target.querySelectorAll<HTMLElement>("[data-overview-focus]")).find((element) =>
    marks.includes(element.dataset.overviewFocus ?? ""),
  );
}

// A narrow week table shows one week: focusing its tab selects it. A wide table
// shows every week and hides the tabs.
function showWeek(target: HTMLElement, week: JumpFocus["week"]): void {
  const table = target.closest<HTMLElement>(".overview-table");
  if (table?.dataset.narrow !== "true") return;
  table
    .querySelector<HTMLElement>(
      `[data-overview-week-tab="${CSS.escape(week)}"][aria-selected="false"]`,
    )
    ?.focus({ preventScroll: true });
}

export function hasNewRecordField(jump: JumpFocus): boolean {
  const target = document.getElementById(jump.id);
  return target !== null && newRecordField(target, jump) !== undefined;
}

// A product header owns the focusable toggle. A lead's product takes the focus
// to its new-record field, or takes it itself when it has none. With
// `awaitField` a lead's card that has no field yet is not taken.
export function focusJumpTarget(jump: JumpFocus, awaitField = false): boolean {
  const target = document.getElementById(jump.id);
  if (!target) return false;
  const toggle = document.getElementById(`${jump.id}-toggle`);
  const field = toggle ? undefined : newRecordField(target, jump);
  if (!field && awaitField && jump.id.startsWith(PRODUCT_CARD)) return false;
  target.scrollIntoView({ block: "start" });
  if (!field) {
    (toggle ?? target).focus({ preventScroll: true });
    return true;
  }
  showWeek(target, jump.week);
  // The picked week is on screen only after React has rendered it.
  queueMicrotask(() => {
    revealAndFocus(field, { scope: target });
  });
  return true;
}

// Waits for a target that renders later. The card can come before its editor, so
// the card itself is taken only when the wait ends without a field. A key or a
// press means the user has moved on. Returns the way to stop waiting.
export function awaitJumpTarget(jump: JumpFocus): () => void {
  const observer = new MutationObserver(() => {
    if (focusJumpTarget(jump, true)) stop();
  });
  const timer = window.setTimeout(() => {
    stop();
    focusJumpTarget(jump);
  }, TARGET_WAIT_MS);
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    document.removeEventListener("keydown", stop, true);
    document.removeEventListener("pointerdown", stop, true);
  };
  observer.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("keydown", stop, true);
  document.addEventListener("pointerdown", stop, true);
  return stop;
}

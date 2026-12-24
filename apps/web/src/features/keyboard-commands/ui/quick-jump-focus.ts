import { revealAndFocus } from "../../../shared/ui/feedback/reveal-and-focus";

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
// hides the tabs, so the browser leaves the focus where it is.
function showWeek(target: HTMLElement, week: JumpFocus["week"]): void {
  target
    .closest(".overview-table")
    ?.querySelector<HTMLElement>(
      `[data-overview-week-tab="${CSS.escape(week)}"][aria-selected="false"]`,
    )
    ?.focus();
}

// A product header owns the focusable toggle. A lead's product takes the focus
// to its new-record field, or takes it itself when it has none.
export function focusJumpTarget(jump: JumpFocus): boolean {
  const target = document.getElementById(jump.id);
  if (!target) return false;
  target.scrollIntoView({ block: "start" });
  const toggle = document.getElementById(`${jump.id}-toggle`);
  const field = toggle ? undefined : newRecordField(target, jump);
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

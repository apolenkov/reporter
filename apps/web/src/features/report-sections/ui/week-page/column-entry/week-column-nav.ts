import { matchesShortcut } from "../../../../../shared/lib/keyboard/shortcut-registry";

// The week page walks one column with the bare arrows: the entry field at its
// head, the records below, and back again. Only the page's own lane answers,
// so a grid elsewhere keeps the arrows to itself. The handlers take the plain
// shape both a React synthetic event and a window listener report, because a
// row is not focusable and answers its keys from the page.
const ENTRY_FIELD =
  'textarea[data-overview-focus^="add:"], textarea[data-overview-focus^="entry:"]';
const RECORD_TRIGGER = ".overview-record-trigger";

export interface ColumnKeyEvent {
  readonly key: string;
  readonly altKey?: boolean | undefined;
  readonly shiftKey?: boolean | undefined;
  readonly ctrlKey?: boolean | undefined;
  readonly metaKey?: boolean | undefined;
  readonly target: EventTarget | null;
  preventDefault(): void;
}

/** Focuses the entry field or the next/previous record of the lane, wrapping at both ends. */
function moveColumnFocus(from: Element, delta: -1 | 1): boolean {
  const lane = from.closest("[data-overview-lineage-lane]");
  if (!lane) return false;
  const field = lane.querySelector<HTMLTextAreaElement>(ENTRY_FIELD);
  const records = Array.from(lane.querySelectorAll<HTMLElement>(RECORD_TRIGGER));
  const steps: readonly HTMLElement[] = field ? [field, ...records] : records;
  const at = steps.indexOf(from as HTMLElement);
  if (at === -1 || steps.length < 2) return false;
  const next = steps[(at + delta + steps.length) % steps.length];
  if (!next) return false;
  next.focus();
  return true;
}

function bareArrow(event: ColumnKeyEvent): -1 | 1 | null {
  if (matchesShortcut(event, "recordsDown")) return 1;
  if (matchesShortcut(event, "recordsUp")) return -1;
  return null;
}

/** An empty entry field answers the bare arrows by walking the column. */
export function entryFieldArrows(event: ColumnKeyEvent): void {
  const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
  if (field?.value !== "") return;
  const delta = bareArrow(event);
  if (delta !== null && moveColumnFocus(field, delta)) event.preventDefault();
}

/** From a record, the bare arrows walk on to its neighbour or back to the field. */
export function recordArrows(event: ColumnKeyEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  const trigger = target?.closest<HTMLElement>(RECORD_TRIGGER);
  if (!trigger) return;
  const delta = bareArrow(event);
  if (delta !== null && moveColumnFocus(trigger, delta)) event.preventDefault();
}

/** True when the key was pressed inside a field that owns its own caret. */
export function pressedInTextField(event: ColumnKeyEvent): boolean {
  const target = event.target instanceof Element ? event.target : null;
  return target?.closest("input, textarea, [contenteditable]") instanceof Element;
}

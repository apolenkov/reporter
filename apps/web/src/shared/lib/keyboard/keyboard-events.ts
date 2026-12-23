// Decouples the visible header entries from the keyboard layer mounted in the
// app layout, so a menu item on a phone opens the same palette as Cmd/Ctrl+K.
export const QUICK_JUMP_EVENT = "weeklyreport:quick-jump";

export function requestQuickJump(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(QUICK_JUMP_EVENT));
}

// Sent when the jump target is not on the page, so that the screen holding it
// behind a step can show it. The detail is the id of the target.
export const JUMP_TARGET_EVENT = "weeklyreport:jump-target";

// The lead's status editor, held by the same step as the product cards.
export const STATUS_EDITOR_TARGET = "overview-status-editor";

export function requestJumpTarget(id: string): void {
  window.dispatchEvent(new CustomEvent(JUMP_TARGET_EVENT, { detail: id }));
}

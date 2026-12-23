// Decouples the visible header entries from the keyboard layer mounted in the
// app layout, so a menu item on a phone opens the same palette as Cmd/Ctrl+K.
export const QUICK_JUMP_EVENT = "weeklyreport:quick-jump";

export function requestQuickJump(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(QUICK_JUMP_EVENT));
}

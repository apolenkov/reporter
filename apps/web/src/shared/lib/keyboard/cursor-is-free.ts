/**
 * Whether a finished action may place the cursor: nothing holds it, or only the
 * control that started the action (`origin`), which the action has disabled.
 */
export function cursorIsFree(origin: Element | null = null): boolean {
  const active = document.activeElement;
  return !active || active === document.body || active === origin || active.matches(":disabled");
}

/** The dimmed backdrop of the topmost open dialog. */
export function dialogOverlay(): HTMLElement {
  const overlay = [...document.querySelectorAll<HTMLElement>('[data-slot="dialog-overlay"]')].at(
    -1,
  );
  if (!overlay) throw new Error("no open dialog overlay");
  return overlay;
}

import { useEffect, useRef } from "react";

/**
 * Closing the editor reflows its row: controls wrapped below it move back up.
 * A press that blurred the editor must land before that, so the close waits
 * until that pointer is released and its click has been dispatched. Leaving
 * the window abandons the press and closes at once.
 */
export function usePressAwareFinish(): (finish: () => void) => void {
  const pressed = useRef<number | null>(null);
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    const take = () => {
      const finish = pending.current;
      pending.current = null;
      pressed.current = null;
      return finish;
    };
    const down = (event: PointerEvent) => {
      pressed.current = event.pointerId;
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pressed.current) return;
      const finish = take();
      if (finish) window.setTimeout(finish, 0);
    };
    const abandon = () => {
      take()?.();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("blur", abandon);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("blur", abandon);
      pending.current = null;
    };
  }, []);
  return (finish: () => void) => {
    if (pressed.current === null) window.setTimeout(finish, 0);
    else pending.current = finish;
  };
}

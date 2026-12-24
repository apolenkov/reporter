import { useEffect, useRef } from "react";

interface PressListeners {
  readonly down: (event: PointerEvent) => void;
  readonly up: (event: PointerEvent) => void;
  readonly abandon: () => void;
}

function listenForPresses({ down, up, abandon }: PressListeners): () => void {
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  window.addEventListener("blur", abandon);
  return () => {
    window.removeEventListener("pointerdown", down, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", up, true);
    window.removeEventListener("blur", abandon);
  };
}

// A click is dispatched right after the release, so the close queues behind it.
function finishAfterClick(finish: (() => void) | null): void {
  if (finish) window.setTimeout(finish, 0);
}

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
      [pending.current, pressed.current] = [null, null];
      return finish;
    };
    const unlisten = listenForPresses({
      down: (event) => {
        pressed.current = event.pointerId;
      },
      up: (event) => {
        if (event.pointerId === pressed.current) finishAfterClick(take());
      },
      abandon: () => {
        take()?.();
      },
    });
    return () => {
      unlisten();
      pending.current = null;
    };
  }, []);
  return (finish: () => void) => {
    if (pressed.current === null) window.setTimeout(finish, 0);
    else pending.current = finish;
  };
}

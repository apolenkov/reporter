import { useEffect, useEffectEvent } from "react";

import { JUMP_TARGET_EVENT } from "../../lib/keyboard/keyboard-events";

// For a screen that can bring a jump target onto the page: the palette asks by
// event, and a screen opened afterwards finds the target in its address.
export function useJumpTarget(reveal: (targetId: string) => void): void {
  const onTarget = useEffectEvent((targetId: string) => {
    if (targetId !== "" && document.getElementById(targetId) === null) reveal(targetId);
  });
  useEffect(() => {
    const onJump = (event: Event) => {
      if (event instanceof CustomEvent) onTarget(String(event.detail));
    };
    window.addEventListener(JUMP_TARGET_EVENT, onJump);
    onTarget(window.location.hash.slice(1));
    return () => {
      window.removeEventListener(JUMP_TARGET_EVENT, onJump);
    };
  }, []);
}

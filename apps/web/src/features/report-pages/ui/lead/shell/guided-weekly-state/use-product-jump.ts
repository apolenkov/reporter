import { useEffect, useEffectEvent } from "react";
import { flushSync } from "react-dom";

import {
  JUMP_TARGET_EVENT,
  STATUS_EDITOR_TARGET,
} from "../../../../../../shared/lib/keyboard/keyboard-events";
import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import { skipLandingEntryFocus } from "../retained-record-copy-form/use-landing-entry-focus";

const PRODUCT_TARGET = "product:";

// Product cards and the status editor are on Step 2 only, so a jump to one, or an
// address naming a product, opens that step. Unsaved input keeps the steps locked.
export function useProductJump(
  reportId: string,
  pendingInput: boolean,
  setStep: (step: GuidedWeeklyStep) => void,
): void {
  const showTarget = useEffectEvent((targetId: string, byJump: boolean) => {
    const onStep2 = targetId === STATUS_EDITOR_TARGET || targetId.startsWith(PRODUCT_TARGET);
    if (pendingInput || !onStep2) return;
    // The focus belongs to the target asked for, not to the first entry line.
    if (byJump) skipLandingEntryFocus();
    setStep("write");
  });
  useEffect(() => {
    const onJump = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const targetId = String(event.detail);
      const show = () => {
        showTarget(targetId, true);
      };
      // The submit dialog opens the editor right after asking, so Step 2 renders now.
      if (targetId === STATUS_EDITOR_TARGET) flushSync(show);
      else show();
    };
    window.addEventListener(JUMP_TARGET_EVENT, onJump);
    showTarget(window.location.hash.slice(1), false);
    return () => {
      window.removeEventListener(JUMP_TARGET_EVENT, onJump);
    };
  }, [reportId]);
}

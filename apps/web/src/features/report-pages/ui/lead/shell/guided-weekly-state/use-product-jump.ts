import { useEffect, useEffectEvent } from "react";
import { flushSync } from "react-dom";

import {
  JUMP_TARGET_EVENT,
  STATUS_EDITOR_TARGET,
} from "../../../../../../shared/lib/keyboard/keyboard-events";
import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import { skipLandingEntryFocus } from "../retained-record-copy-form/use-landing-entry-focus";

const PRODUCT_TARGET = "product:";

function isRecord(id: string): boolean {
  return /^(?:show-in-report|review-record):(?:risk|decision):/u.test(id);
}

// Product cards and the status editor are on Step 2 only, so a jump to one, or an
// address naming a product, opens that step. Unsaved input keeps the steps locked.
export function useProductJump(
  reportId: string,
  pendingInput: boolean,
  setStep: (step: GuidedWeeklyStep) => void,
): void {
  const showTarget = useEffectEvent((targetId: string, byJump: boolean) => {
    if (pendingInput || !isWriteTarget(targetId)) return;
    // The focus belongs to the target asked for, not to the first entry line.
    if (byJump || isRecord(targetId)) skipLandingEntryFocus();
    setStep("write");
  });
  useEffect(() => {
    const onJump = (event: Event) => {
      handleJump(event, showTarget);
    };
    window.addEventListener(JUMP_TARGET_EVENT, onJump);
    const fromAddress = () => {
      showTarget(window.location.hash.slice(1), false);
    };
    fromAddress();
    window.addEventListener("hashchange", fromAddress);
    return () => {
      window.removeEventListener(JUMP_TARGET_EVENT, onJump);
      window.removeEventListener("hashchange", fromAddress);
    };
  }, [reportId]);
}

function handleJump(event: Event, showTarget: (id: string, byJump: boolean) => void) {
  if (!(event instanceof CustomEvent)) return;
  const id = String(event.detail);
  if (id === STATUS_EDITOR_TARGET)
    flushSync(() => {
      showTarget(id, true);
    });
  else showTarget(id, true);
}

function isWriteTarget(id: string): boolean {
  return id === STATUS_EDITOR_TARGET || id.startsWith(PRODUCT_TARGET) || isRecord(id);
}

import { useEffect, useRef } from "react";

import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";

/** A short screen scrolls the page itself, a taller one scrolls the report area. */
function scrollToStart(): void {
  const scrollport = document.querySelector(".lead-completion-scrollport");
  if (scrollport) scrollport.scrollTop = 0;
  document.documentElement.scrollTop = 0;
}

/**
 * A step chosen by hand opens at its top: the way forward sits under the
 * records, and the page would stay scrolled past the first field. Jumps to one
 * record call `setStep` themselves and keep their own place.
 */
export function useStepStart(
  step: GuidedWeeklyStep,
  setStep: (step: GuidedWeeklyStep) => void,
): (step: GuidedWeeklyStep) => void {
  const chosen = useRef<GuidedWeeklyStep>(null);
  useEffect(() => {
    const wanted = chosen.current;
    chosen.current = null;
    if (wanted === step) scrollToStart();
  }, [step]);
  return (next) => {
    chosen.current = next === step ? null : next;
    setStep(next);
  };
}

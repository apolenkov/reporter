import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import {
  guidedStepFromParam,
  type GuidedWeeklyStep,
} from "../guided-weekly-flow/guided-weekly-model";

/** A short screen scrolls the page itself, a taller one scrolls the report area. */
function scrollToStart(): void {
  const scrollport = document.querySelector(".lead-completion-scrollport");
  if (scrollport) scrollport.scrollTop = 0;
  document.documentElement.scrollTop = 0;
}

/** The address keeps the open tab, so a reload or Back returns to the same screen. */
const STEP_PARAM = "step";

function stepAddress(
  pathname: string,
  searchParams: URLSearchParams,
  step: GuidedWeeklyStep,
): string {
  const next = new URLSearchParams(searchParams.toString());
  next.set(STEP_PARAM, step);
  return `${pathname}?${next.toString()}`;
}

function addressAction(
  written: Set<GuidedWeeklyStep>,
  step: GuidedWeeklyStep,
  { url, moved }: { url: GuidedWeeklyStep | null; moved: boolean },
) {
  if (url === step) {
    if (moved) written.clear();
    return "stay";
  }
  if (url !== null && moved && !written.delete(url)) return "open";
  return "write";
}

// The open step and the address stay in step with each other. An address that
// moved while the step did not (a link, Back, a reload on another URL) names a
// tab the Lead asked for: opening it outranks the tab memory. Our own writes
// arrive late, so a quick second choice must not be undone by the echo of the first.
function useStepAddress(
  step: GuidedWeeklyStep,
  setStep: (step: GuidedWeeklyStep) => void,
  enabled: boolean,
): void {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlStep = guidedStepFromParam(searchParams.get(STEP_PARAM));
  const seen = useRef<{ urlStep: GuidedWeeklyStep | null } | null>(null);
  const written = useRef(new Set<GuidedWeeklyStep>());
  useEffect(() => {
    const moved = seen.current?.urlStep !== urlStep;
    seen.current = { urlStep };
    if (!enabled) return;
    const action = addressAction(written.current, step, { url: urlStep, moved });
    if (action === "stay") return;
    if (action === "open" && urlStep) {
      setStep(urlStep);
      return;
    }
    // The open step is what a reload should return to.
    written.current.add(step);
    router.replace(stepAddress(pathname, searchParams, step), { scroll: false });
  }, [step, urlStep, pathname, searchParams, router, setStep, enabled]);
}

/**
 * A step chosen by hand opens at its top: the way forward sits under the
 * records, and the page would stay scrolled past the first field. Jumps to one
 * record call `setStep` themselves and keep their own place. The open step also
 * lives in the address, where a link or Back can send the Lead elsewhere —
 * unless there is no step flow to keep (a read-only report leaves the address be).
 */
export function useStepStart(
  step: GuidedWeeklyStep,
  setStep: (step: GuidedWeeklyStep) => void,
  enabled = true,
): (step: GuidedWeeklyStep) => void {
  const chosen = useRef<GuidedWeeklyStep>(null);
  useEffect(() => {
    const wanted = chosen.current;
    chosen.current = null;
    if (wanted === step) scrollToStart();
  }, [step]);
  useStepAddress(step, setStep, enabled);
  return (next) => {
    if (!enabled) return;
    chosen.current = next === step ? null : next;
    setStep(next);
  };
}

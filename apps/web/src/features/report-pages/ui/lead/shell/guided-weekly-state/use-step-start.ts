import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

import {
  guidedStepFromParam,
  type GuidedWeeklyStep,
} from "../guided-weekly-flow/guided-weekly-model";
import { readStepPosition, restoreStepPosition, type StepPosition } from "./step-position";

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
 * Only explicit tab choices restore the position. A validation jump owns its own focus.
 */
export function useStepStart(
  step: GuidedWeeklyStep,
  setStep: (step: GuidedWeeklyStep) => void,
  enabled = true,
): (step: GuidedWeeklyStep) => void {
  const reportId = usePathname();
  const chosen = useRef<GuidedWeeklyStep>(null);
  const positions = useRef(new Map<string, StepPosition>());
  useLayoutEffect(() => {
    const wanted = chosen.current;
    chosen.current = null;
    if (wanted === step) restoreStepPosition(positions.current.get(`${reportId}:${step}`));
  }, [step, reportId]);
  useStepAddress(step, setStep, enabled);
  return (next) => {
    if (!enabled) return;
    if (next !== step) positions.current.set(`${reportId}:${step}`, readStepPosition());
    chosen.current = next === step ? null : next;
    setStep(next);
  };
}

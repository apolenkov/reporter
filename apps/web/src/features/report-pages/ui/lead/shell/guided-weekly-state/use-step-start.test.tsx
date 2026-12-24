import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import { useStepStart } from "./use-step-start";

const SCROLLED = 240;
const scroll = { port: document.createElement("div") };

// jsdom has no layout and keeps scrollTop at 0, so the position is a plain value.
beforeEach(() => {
  scroll.port = document.createElement("div");
  scroll.port.className = "lead-completion-scrollport";
  Object.defineProperty(scroll.port, "scrollTop", { writable: true, value: SCROLLED });
  document.body.append(scroll.port);
});

afterEach(() => {
  scroll.port.remove();
});

function renderStep(step: GuidedWeeklyStep) {
  const setStep = vi.fn<(step: GuidedWeeklyStep) => void>();
  const hook = renderHook(
    (props: { step: GuidedWeeklyStep }) => useStepStart(props.step, setStep),
    {
      initialProps: { step },
    },
  );
  return { ...hook, setStep };
}

it("opens a step chosen by hand at its top", () => {
  const { result, rerender, setStep } = renderStep("carry");

  result.current("write");
  expect(setStep).toHaveBeenCalledWith("write");
  expect(scroll.port.scrollTop).toBe(SCROLLED);

  rerender({ step: "write" });
  expect(scroll.port.scrollTop).toBe(0);
});

it("keeps the place when the page changes the step itself or the open step is chosen again", () => {
  const { result, rerender } = renderStep("preview");

  rerender({ step: "write" });
  expect(scroll.port.scrollTop).toBe(SCROLLED);

  result.current("write");
  rerender({ step: "write" });
  expect(scroll.port.scrollTop).toBe(SCROLLED);
});

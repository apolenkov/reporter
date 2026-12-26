import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import { useStepStart } from "./use-step-start";

const SCROLLED = 240;
const scroll = { port: document.createElement("div") };

const nav = vi.hoisted(() => ({
  params: new URLSearchParams(),
  replace: vi.fn<(href: string, options?: { scroll?: boolean }) => void>(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/reporter/report/r-1",
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => nav.params,
}));

// jsdom has no layout and keeps scrollTop at 0, so the position is a plain value.
beforeEach(() => {
  nav.params.delete("step");
  nav.replace.mockClear();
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

it("writes the open step into the address so a reload or Back returns to it", () => {
  const { result, rerender } = renderStep("carry");
  expect(nav.replace).toHaveBeenLastCalledWith("/reporter/report/r-1?step=carry", {
    scroll: false,
  });

  result.current("write");
  rerender({ step: "write" });
  expect(nav.replace).toHaveBeenLastCalledWith("/reporter/report/r-1?step=write", {
    scroll: false,
  });
});

it("opens the tab the address names when the address moved without a step change", () => {
  const { rerender, setStep } = renderStep("carry");

  // A link or Back rewrote the address; the screen still shows the old tab.
  nav.params.set("step", "preview");
  rerender({ step: "carry" });

  // The named tab wins over the tab the Lead had open.
  expect(setStep).toHaveBeenCalledWith("preview");
});

it("keeps a quick second choice when the address catches up with the first one", () => {
  nav.params.set("step", "write");
  const { rerender, setStep } = renderStep("write");

  // Two choices in a row, both made before the address moved.
  rerender({ step: "carry" });
  rerender({ step: "preview" });
  nav.params.set("step", "carry");
  rerender({ step: "preview" });
  expect(setStep).not.toHaveBeenCalled();

  nav.params.set("step", "preview");
  rerender({ step: "preview" });
  expect(setStep).not.toHaveBeenCalled();

  // A later link to that same tab is a request again, not an echo.
  nav.params.set("step", "carry");
  rerender({ step: "preview" });
  expect(setStep).toHaveBeenCalledWith("carry");
});

it("leaves the address alone when it already names the open step", () => {
  nav.params.set("step", "preview");
  renderStep("preview");
  expect(nav.replace).not.toHaveBeenCalled();
});

it("leaves the address as it is when there is no step flow to keep", () => {
  const setStep = vi.fn<(step: GuidedWeeklyStep) => void>();
  renderHook(() => useStepStart("write", setStep, false));
  expect(nav.replace).not.toHaveBeenCalled();
  expect(setStep).not.toHaveBeenCalled();
});

it("ignores a delayed preview after returning to the current address", () => {
  nav.params.set("step", "write");
  const { rerender, setStep } = renderStep("write");
  rerender({ step: "preview" });
  rerender({ step: "write" });
  nav.params.set("step", "preview");
  rerender({ step: "write" });
  expect(setStep).not.toHaveBeenCalled();
  expect(nav.replace).toHaveBeenLastCalledWith("/reporter/report/r-1?step=write", {
    scroll: false,
  });
});

it("keeps a draft on its step when Continue is invoked while navigation is disabled", () => {
  const setStep = vi.fn<(step: GuidedWeeklyStep) => void>();
  const { result } = renderHook(() => useStepStart("carry", setStep, false));
  result.current("write");
  expect(setStep).not.toHaveBeenCalled();
});

it("returns to the saved row before paint and leaves explicit jumps alone", () => {
  const { result, rerender } = renderStep("write");
  const card = document.createElement("article");
  card.id = "product:one";
  const row = document.createElement("button");
  row.dataset.overviewFocus = "title:current:one";
  card.append(row);
  scroll.port.append(card);
  const bounds = vi.spyOn(row, "getBoundingClientRect");
  bounds.mockReturnValue(new DOMRect(0, 32, 120, 44));
  result.current("preview");
  rerender({ step: "preview" });
  expect(scroll.port.scrollTop).toBe(0);
  scroll.port.scrollTop = 60;
  result.current("write");
  bounds.mockReturnValue(new DOMRect(0, 72, 120, 44));
  rerender({ step: "write" });
  expect(scroll.port.scrollTop).toBe(SCROLLED + 40);
  rerender({ step: "preview" });
  expect(scroll.port.scrollTop).toBe(SCROLLED + 40);
});

it("remembers each tab even with no row in view", () => {
  const { result, rerender } = renderStep("carry");
  result.current("write");
  rerender({ step: "write" });
  result.current("carry");
  rerender({ step: "carry" });
  expect(scroll.port.scrollTop).toBe(SCROLLED);
});

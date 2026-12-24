import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePressAwareFinish } from "../press-aware-finish";

function pointer(type: "pointerdown" | "pointerup" | "pointercancel", pointerId = 1): void {
  window.dispatchEvent(Object.assign(new Event(type), { pointerId }));
}

function pressAndRequestClose() {
  const finish = vi.fn();
  const hook = renderHook(() => usePressAwareFinish());
  pointer("pointerdown");
  hook.result.current(finish);
  vi.runAllTimers();
  return { finish, hook };
}

describe("usePressAwareFinish", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("closes in the next task when no pointer is pressed", () => {
    const finish = vi.fn();
    const hook = renderHook(() => usePressAwareFinish());
    hook.result.current(finish);
    expect(finish).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it("closes once, after the release of the press that blurred the editor", () => {
    const { finish } = pressAndRequestClose();
    expect(finish).not.toHaveBeenCalled();
    pointer("pointerup", 2);
    vi.runAllTimers();
    expect(finish).not.toHaveBeenCalled();
    pointer("pointerup");
    expect(finish).not.toHaveBeenCalled();
    vi.runAllTimers();
    pointer("pointerup");
    vi.runAllTimers();
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it("closes once when the press is cancelled", () => {
    const { finish } = pressAndRequestClose();
    pointer("pointercancel");
    vi.runAllTimers();
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it("closes at once when the window loses focus during the press", () => {
    const { finish } = pressAndRequestClose();
    window.dispatchEvent(new Event("blur"));
    expect(finish).toHaveBeenCalledTimes(1);
    pointer("pointerup");
    vi.runAllTimers();
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it("does not close when unmounted before the release", () => {
    const { finish, hook } = pressAndRequestClose();
    hook.unmount();
    pointer("pointerup");
    vi.runAllTimers();
    expect(finish).not.toHaveBeenCalled();
  });
});

import { armSaveTimer } from "../autosave-effects";

export interface SaveTimer {
  /** Arms a new debounce and returns the cleanup of exactly that timer. */
  readonly arm: (callback: () => void, delay: number) => () => void;
  readonly cancel: () => void;
}

export function createSaveTimer(): SaveTimer {
  const slot: { timer: ReturnType<typeof setTimeout> | null } = { timer: null };
  return {
    arm: (callback: () => void, delay: number) => {
      const { timer, cancel } = armSaveTimer(callback, delay);
      slot.timer = timer;
      return cancel;
    },
    cancel: () => {
      if (slot.timer === null) return;
      clearTimeout(slot.timer);
      slot.timer = null;
    },
  };
}

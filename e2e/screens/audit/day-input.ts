import { command } from "../../lead-form/browser.js";

export interface DayInput {
  tap: (ref: string) => Promise<void>;
  back: () => Promise<void>;
  pressKey: (key: string) => Promise<void>;
  fill: (ref: string, text: string) => Promise<void>;
  select: (ref: string, value: string) => Promise<void>;
}

/** Pointer work; every press passes here, so a step can count its presses. */
export const createInput = (counter: { add: () => void }): DayInput => {
  const input = async (args: string[]): Promise<void> => {
    counter.add();
    await command(args);
  };
  return {
    tap: (ref) => input(["click", ref]),
    back: () => input(["back"]),
    pressKey: (key) => input(["press", key]),
    select: (ref, value) => input(["select", ref, value]),
    fill: (ref, text) => input(["fill", ref, text]),
  };
};

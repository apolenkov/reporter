import test from "node:test";

import { reload } from "../../browser.js";
import { registerE2eHooks } from "../../fixtures.js";
import { type Input, KEYBOARD, POINTER, signInAsLead } from "./ru-input.js";
import {
  continueToWrite,
  extendRecord,
  submitSection,
  waitReadable,
  writeWeek,
} from "./ru-lead-steps.js";

registerE2eHooks();

const JOURNEYS: readonly (readonly [string, Input])[] = [
  ["with the mouse", POINTER],
  ["with the keyboard only", KEYBOARD],
];

async function leadWeek(input: Input): Promise<void> {
  const record = "E2E ввод: обновили справочник";
  const addition = " и проверили выгрузку";
  await signInAsLead(input);
  await writeWeek(input, record);

  await reload();
  await continueToWrite(input);
  await waitReadable(record);

  await extendRecord(input, record, addition);
  await submitSection(input);
  await waitReadable(`${record}${addition}`);
}

for (const [manner, input] of JOURNEYS) {
  void test(`a lead signs in, writes, reloads, edits and submits ${manner}`, async () => {
    await leadWeek(input);
  });
}

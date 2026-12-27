// Form actions for the lead-day run.
import assert from "node:assert/strict";
import { join } from "node:path";

import { command, refsByRole, snapshot } from "../../lead-form/browser.js";
import { waitClosed, waitScope } from "../../lead-form/helpers.js";
import { waitSnapshot } from "../../lead-form/overview/wait-snapshot.js";
import { RU } from "../../lead-form/tests/circle/ru-labels.js";
import { SHOTS_DIR_ENV, shotsDirectory } from "../screen-catalog.js";
import { DAY } from "./lead-day-labels.js";
import { waitFn, waitSaved } from "./lead-day-probe.js";
import type { DayRun, Scope } from "./lead-day-support.js";

interface RecordFormSpec {
  readonly addLabel: string;
  readonly formName: string;
  readonly inside: Scope;
  readonly mainField: RegExp;
  readonly mainText: string;
  readonly details: readonly (readonly [RegExp, string])[];
  readonly kind: "risk" | "decision";
}

async function openRecordModal(run: DayRun, spec: RecordFormSpec): Promise<Scope> {
  const heights = () =>
    command([
      "eval",
      "JSON.stringify([...document.querySelectorAll('main article')].map(node => node.getBoundingClientRect().height))",
    ]).then((data) => data.result);
  const before = await heights();
  await run.tap(await run.findRef("button", spec.addLabel, spec.inside));
  const form: Scope = { role: "form", name: spec.formName };
  await waitScope(form);
  assert.equal(await heights(), before, "Opening a record must preserve card heights");
  assert.equal(
    (
      await command([
        "eval",
        "Boolean(document.querySelector('[role=dialog][aria-modal=true] form textarea:focus'))",
      ])
    ).result,
    true,
  );
  return form;
}

/** Fills a risk or decision form: its text, its opened details, its save. */
export async function fillRecordForm(run: DayRun, spec: RecordFormSpec): Promise<void> {
  const form = await openRecordModal(run, spec);
  await run.fillField(form, spec.mainField, spec.mainText);
  const first = spec.details[0];
  if (first !== undefined && !(await run.showsField(form, first[0]))) {
    await run.tap(await run.findRef("button", DAY.addDetails, form));
  }
  for (const [label, text] of spec.details) {
    await run.fillField(form, label, text);
  }
  const directory = shotsDirectory(process.env[SHOTS_DIR_ENV]);
  await command([
    "screenshot",
    join(directory, `after-editor-${spec.kind}-${String(run.width)}.png`),
  ]);
  await run.tap(await run.findRef("button", DAY.saveRecord, form));
  await waitClosed(form);
  await waitSaved();
}

/** Carrying work into this week can add required progress choices. */
export async function confirmProgress(run: DayRun): Promise<number> {
  const buttons = (data: Awaited<ReturnType<typeof snapshot>>) =>
    refsByRole(data, "button", RU.unsetStatus);
  const count = buttons(await snapshot()).length;
  for (let pending = count; pending > 0; pending -= 1) {
    await run.clickRole("button", RU.unsetStatus);
    await run.clickRole("menuitem", RU.inProgress);
    await waitSnapshot(
      (data) => buttons(data).length < pending,
      "Expected fewer unconfirmed carried items",
    );
  }
  if (count > 0) await waitSaved();
  return count;
}

export async function waitVisibleRecord(
  unit: string,
  kind: "risk" | "decision",
  text: string,
): Promise<void> {
  await waitFn(
    `Array.from(document.querySelectorAll('main article [id^="show-in-report:${kind}:"]')).some(row =>
            row.closest('article')?.getAttribute('aria-label') === ${JSON.stringify(unit)} &&
            row.getClientRects().length > 0 && row.textContent.includes(${JSON.stringify(text)}))`,
  );
}

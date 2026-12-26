// The risk and decision forms of the lead-day run.
import { waitClosed, waitScope } from "../../lead-form/helpers.js";
import { DAY } from "./lead-day-labels.js";
import { waitSaved } from "./lead-day-probe.js";
import type { DayRun, Scope } from "./lead-day-support.js";

interface RecordFormSpec {
  readonly addLabel: string;
  readonly formName: string;
  readonly inside: Scope;
  readonly mainField: RegExp;
  readonly mainText: string;
  readonly details: readonly (readonly [RegExp, string])[];
  readonly saveLabel: string;
}

/** Fills a risk or decision form: its text, its opened details, its save. */
export async function fillRecordForm(run: DayRun, spec: RecordFormSpec): Promise<void> {
  await run.tap(await run.findRef("button", spec.addLabel, spec.inside));
  const form: Scope = { role: "form", name: spec.formName };
  await waitScope(form);
  await run.fillField(form, spec.mainField, spec.mainText);
  const first = spec.details[0];
  if (first !== undefined && !(await run.showsField(form, first[0]))) {
    await run.tap(await run.findRef("button", DAY.addDetails, form));
    for (const [label, text] of spec.details) {
      await run.fillField(form, label, text);
    }
  }
  await run.tap(await run.findRef("button", spec.saveLabel, form));
  await waitClosed(form);
  await waitSaved();
}

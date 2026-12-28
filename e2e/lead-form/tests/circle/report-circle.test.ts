import assert from "node:assert/strict";
import test from "node:test";

import { CIRCLE_TEXTS } from "../../../setup/fixture-data.js";
import { close, headSession, reload } from "../../browser.js";
import { registerE2eHooks } from "../../fixtures.js";
import { roleText, waitScope } from "../../helpers.js";
import { openWriteStep } from "../../week-page.js";
import {
  headPublishes,
  headReadsRecord,
  headSendsBack,
  signInSecondPerson,
  viewerReadsPublishedRecord,
} from "./ru-head-steps.js";
import { POINTER, signInAsLead } from "./ru-input.js";
import { RU } from "./ru-labels.js";
import { continueToWrite, extendRecord, submitSection, writeWeek } from "./ru-lead-steps.js";

registerE2eHooks();

const RECORD = CIRCLE_TEXTS.record;
const ADDITION = CIRCLE_TEXTS.addition;
const REASON = CIRCLE_TEXTS.reason;

async function leadFixesAndResubmits(): Promise<void> {
  await reload();
  await openWriteStep();
  await continueToWrite(POINTER);
  await waitScope({ role: "region", name: RU.feedback });
  assert((await roleText("region", RU.feedback)).includes(REASON));
  await extendRecord(POINTER, RECORD, ADDITION);
  await submitSection(POINTER);
}

async function viewerReadsPublished(): Promise<void> {
  // A fresh browser drops the head's session before the viewer signs in.
  await close(headSession());
  await signInSecondPerson("viewer");
  await viewerReadsPublishedRecord(`${RECORD}${ADDITION}`);
}

// The return and resubmission alone are covered in English by the submission
// review cases; this journey follows one record to the published report.
void test("a record travels from the lead through return and publication to the viewer", async () => {
  await signInAsLead(POINTER);
  await writeWeek(POINTER, RECORD);
  await submitSection(POINTER);

  await signInSecondPerson("head");
  await headReadsRecord(RECORD);
  await headSendsBack(REASON);

  await leadFixesAndResubmits();
  await headPublishes();
  await viewerReadsPublished();
});

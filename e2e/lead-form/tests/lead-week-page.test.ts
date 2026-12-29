import assert from "node:assert/strict";
import test from "node:test";

import { LOCALE_COOKIE } from "@weeklyreport/shared";

import header from "../../../apps/web/src/i18n/messages/ru/lead-header.json" with { type: "json" };
import week from "../../../apps/web/src/i18n/messages/ru/lead-header-week.json" with { type: "json" };
import overview from "../../../apps/web/src/i18n/messages/ru/lead-overview.json" with { type: "json" };
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { prepareE2eData } from "../../setup/lane/reset.js";
import { loginAsHead, openLeadReport } from "../access.js";
import {
  command,
  findRole,
  headSession,
  open,
  refsByRole,
  snapshot,
  waitText,
} from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import {
  continueToWriteStep,
  entryLabel,
  LEAD_FORM_FIXTURE,
  openEntry,
  scopeCount,
  setOffline,
  waitAutosaveStatus,
  waitClosed,
  waitScope,
} from "../helpers.js";
import {
  closeWeekMore,
  FIRST_FIELD_TOP,
  openReviewStep,
  openWeekMore,
  TARGET_PROBLEMS,
  WEEK_HEADING,
} from "../week-page.js";
import { POINTER, signInAsLead } from "./circle/ru-input.js";
import { entryForm, entryLine } from "./circle/ru-labels.js";
import { continueToWrite, RECORD_PRODUCT } from "./circle/ru-lead-steps.js";
import { ADD_FORM, clickIn, SAVE_ROUTE, startActivityUpdate } from "./lifecycle/entry-controls.js";
import { prepareSubmission, submitReport } from "./lifecycle/submission.js";

registerE2eHooks();

const FOCUS_CLEARS_BAR = `(() => {
  const bar = document.querySelector('.lead-week-actions');
  const element = document.activeElement;
  if (!bar || !element || bar.contains(element)) return true;
  return element.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top + 1;
})()`;

const NOTICE_CLEARS_BAR = `(() => {
  const bar = document.querySelector('.lead-week-actions').getBoundingClientRect();
  const notices = [...document.querySelectorAll('[data-sonner-toast][data-visible=true]')];
  return notices.length > 0 && notices.every(notice => notice.getBoundingClientRect().bottom <= bar.top + 1);
})()`;

const SLIDE_CLEARS_BAR = `(() => {
  const bar = document.querySelector('.lead-week-actions');
  const slide = document.querySelector('[data-testid=meeting-slide]');
  if (!bar || !slide) return false;
  return slide.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top + 1;
})()`;

const BAR_POSITION = "getComputedStyle(document.querySelector('.lead-week-actions')).position";

async function evaluate(script: string): Promise<unknown> {
  return (await command(["eval", script])).result;
}

async function openDraft(width: number, height: number): Promise<void> {
  await command(["set", "viewport", String(width), String(height)]);
  await openLeadReport();
  await continueToWriteStep();
  await command(["wait", "--fn", `(${FIRST_FIELD_TOP}) >= 0`]);
}

for (const [width, height, limit] of [
  [1440, 900, 380],
  [360, 800, 430],
] as const) {
  void test(`the first field starts no lower than ${limit}px at ${width}px`, async (context) => {
    // The height budget applies to a banner-free draft. The demo overlay adds a reviewer note.
    await prepareE2eData("minimal", context.signal);
    await openDraft(width, height);
    assert.equal(scopeCount(await snapshot(), "region", "Reviewer feedback"), 0);
    const top = await evaluate(FIRST_FIELD_TOP);
    assert.ok(
      typeof top === "number" && top >= 0 && top <= limit,
      `First field top: ${String(top)}`,
    );
  });
}

void test("reviewer feedback leaves covered first entries unfocused on a phone", async () => {
  await openDraft(360, 800);
  await waitScope({ role: "region", name: "Reviewer feedback" });
  assert.equal(await evaluate(BAR_POSITION), "fixed");
  const top = await evaluate(FIRST_FIELD_TOP);
  // Allow two pixels of rounding around the measured 730px demo layout.
  assert.ok(typeof top === "number" && top >= 0 && top <= 732, `First field top: ${String(top)}`);
  assert.equal(
    await evaluate(`(() => {
    const field = [...document.querySelectorAll('[data-testid=lead-completion-scrollport] :is(textarea, input)')]
      .find(element => element.checkVisibility());
    const bar = document.querySelector('.lead-week-actions').getBoundingClientRect();
    return field.getBoundingClientRect().bottom > bar.top;
  })()`),
    true,
    "The demo must place the first entry partly behind the phone bar",
  );
  assert.equal(
    await evaluate("document.activeElement.matches('[data-report-heading]')"),
    true,
    "Focus must stay on the heading when the first entry is covered",
  );
  assert.equal(await evaluate(FOCUS_CLEARS_BAR), true);
});

void test("a phone reload restores the selected card and leaves wide folds alone", async () => {
  await openDraft(1440, 900);
  const wide = "main article [data-unit-collapse][aria-expanded=false]";
  const folded = `[...document.querySelectorAll('${wide}')].map(b => b.closest('article').id)`;
  const before = await evaluate(folded);
  await command(["set", "viewport", "360", "800"]);
  const folds = "main article .phone-unit-heading [data-unit-collapse]";
  const openId = `document.querySelector('${folds}[aria-expanded=true]')?.closest('article')?.id`;
  await command(["wait", "--fn", `document.querySelectorAll('${folds}').length > 1`]);
  const selected = await evaluate(
    `document.querySelector('${folds}[aria-expanded=false]')?.closest('article')?.id`,
  );
  assert.ok(typeof selected === "string" && selected);
  await command(["click", `article[id=${JSON.stringify(selected)}] [data-unit-collapse]`]);
  const restored = `${openId} === ${JSON.stringify(selected)}`;
  await command(["wait", "--fn", restored]);
  await command(["reload"]);
  await command(["wait", "--fn", restored]);
  assert.equal(
    await evaluate(`document.querySelectorAll('${folds}[aria-expanded=true]').length`),
    1,
  );
  await command(["set", "viewport", "1440", "900"]);
  await command(["wait", "--fn", "document.querySelector('[data-fold-all]')?.checkVisibility()"]);
  await command(["wait", "--fn", `!document.querySelector('${folds}')`]);
  assert.deepEqual(await evaluate(folded), before);
});

void test("a phone with larger text keeps every week action on screen", async () => {
  await openDraft(360, 800);
  for (const percent of [100, 130, 160]) {
    await evaluate(`document.documentElement.style.fontSize = '${percent}%'; true`);
    assert.equal(await evaluate(TARGET_PROBLEMS), "", `text ${percent}%`);
    await openWeekMore();
    assert.equal(await evaluate(TARGET_PROBLEMS), "", `text ${percent}%, open menu`);
    await closeWeekMore();
  }
});

void test("the pinned phone bar never covers focus and unpins on a short screen", async () => {
  await openDraft(360, 800);
  assert.equal(await evaluate(BAR_POSITION), "fixed");
  await evaluate(`(() => {
    const scrollport = document.querySelector('[data-testid=lead-completion-scrollport]');
    const all = [...scrollport.querySelectorAll('textarea, input, button')]
      .filter(element => element.checkVisibility() && !element.disabled && !element.closest('.lead-week-actions'));
    all.at(-2).focus();
    return true;
  })()`);
  await command(["press", "Tab"]);
  assert.equal(await evaluate(FOCUS_CLEARS_BAR), true);
  await command(["set", "viewport", "360", "480"]);
  assert.notEqual(await evaluate(BAR_POSITION), "fixed");
});

void test("the pinned phone bar leaves the bottom of a slide clear when scrolled down", async () => {
  await command(["set", "viewport", "390", "800"]);
  await openLeadReport("slides");
  assert.equal(await evaluate(BAR_POSITION), "fixed");
  await command(["wait", "--fn", "Boolean(document.querySelector('[data-testid=meeting-slide]'))"]);
  await evaluate("(() => { scrollTo(0, document.documentElement.scrollHeight); return true; })()");
  await command([
    "wait",
    "--fn",
    "scrollY + innerHeight >= document.documentElement.scrollHeight - 1",
  ]);
  assert.equal(await evaluate(SLIDE_CLEARS_BAR), true);
});

void test("a notice stays clear of the pinned actions on a phone with larger text", async () => {
  await openDraft(360, 800);
  await evaluate("document.documentElement.style.fontSize = '160%'; true");
  await openEntry(LEAD_FORM_FIXTURE.activityName);
  await findRole("textbox", entryLabel(LEAD_FORM_FIXTURE.activityName), {
    action: "fill",
    text: "Draft",
  });
  await command(["press", "Escape"]);
  await command(["wait", "--fn", "Boolean(document.querySelector('[data-sonner-toast]'))"]);
  assert.equal(await evaluate(NOTICE_CLEARS_BAR), true);
});

void test("the first fix stays visible above the phone bar without a notice", async () => {
  await openDraft(360, 800);
  await evaluate("document.documentElement.style.fontSize = '160%'; true");
  await openReviewStep();
  await command(["click", '[data-testid="lead-completion-submit"]']);
  await command([
    "wait",
    "--fn",
    "document.activeElement === document.querySelector('[data-blocking-issues] > li')",
  ]);
  assert.equal(await evaluate(FOCUS_CLEARS_BAR), true);
  assert.equal(await evaluate("document.querySelectorAll('[data-sonner-toast]').length"), 0);
});

void test("rare actions of the week page live in the more menu", async () => {
  await openDraft(1440, 900);
  await openWeekMore();
  for (const [role, name] of [
    ["button", "Fill from most recent submitted period"],
    ["button", "Choose past report to fill from"],
    ["switch", "Show closed (archived) report periods"],
    ["combobox", /: select reporting period$/u],
    ["button", "Everyone"],
    ["button", "Mine only"],
    ["button", /report chat/iu],
  ] as const) {
    assert.equal(refsByRole(await snapshot(), role, name).length, 1, `${role}: ${String(name)}`);
  }
  await findRole("link", "Slides", { action: "click" });
  await waitScope(WEEK_HEADING);
  assert.equal(await evaluate("Boolean(document.querySelector('.lead-week-header'))"), true);
});

void test("a submitted week offers reopening instead of Submit", async () => {
  await openDraft(1440, 900);
  await prepareSubmission();
  await submitReport();
  await waitScope(WEEK_HEADING);
  const page = await snapshot();
  assert.equal(refsByRole(page, "button", "Request reopen").length, 1);
  assert.equal(refsByRole(page, "button", /^Submit/u).length, 0);
});

void test("a published week is read-only on the same page", async () => {
  await openLeadReport();
  await open(`/reporter/report/${LEAD_FORM_FIXTURE.previousReportId}`);
  await waitScope(WEEK_HEADING);
  await waitText("Published");
  assert.equal(refsByRole(await snapshot(), "button", /^Submit/u).length, 0);
});

async function openRussianPhone() {
  await command(["set", "viewport", "360", "800"]);
  await command(["cookies", "set", LOCALE_COOKIE, "ru", "--url", E2E_BASE_URL]);
  await signInAsLead(POINTER);
  await continueToWrite(POINTER);
}
const PHONE_STATE = "[data-phone-week-bar] [data-testid=overview-save-state]";

async function visiblePhoneText(): Promise<unknown> {
  return evaluate(`(() => {
    const el=document.querySelector('${PHONE_STATE} + span[aria-hidden=true]');
    if(!el?.checkVisibility()) return null;
    const box=el.getBoundingClientRect();
    const line=el.parentElement.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    if(line.top<0 || line.bottom>innerHeight ||
      box.left<0 || box.right>innerWidth || box.top<line.top || box.bottom>line.bottom ||
      box.width<2 || box.height<2 || text.width<2 || text.height<2 ||
      text.left<box.left-1 || text.right>box.right+1 || text.top<line.top || text.bottom>line.bottom)
      return null;
    return el.innerText.trim();
  })()`);
}

async function phoneLayout(): Promise<{ top: number; height: number }> {
  const value = await evaluate(`(() => {
    const field=document.querySelector('main textarea[aria-label=${JSON.stringify(entryLine(RECORD_PRODUCT))}]');
    const port=document.querySelector('[data-testid=lead-completion-scrollport]');
    const line=document.querySelector('${PHONE_STATE}').parentElement;
    return [field.getBoundingClientRect().top-port.getBoundingClientRect().top+port.scrollTop,
      line.getBoundingClientRect().height];
  })()`);
  assert(Array.isArray(value));
  const top: unknown = value[0];
  const height: unknown = value[1];
  assert(typeof top === "number" && top > 0);
  assert(typeof height === "number" && height > 0);
  return { top, height };
}

async function assertPhoneLayout(initial: { top: number; height: number }): Promise<void> {
  const current = await phoneLayout();
  assert.ok(
    Math.abs(current.height - initial.height) <= 1,
    `The status line changed height from ${initial.height} to ${current.height}`,
  );
  assert.ok(
    Math.abs(current.top - initial.top) <= 1,
    `The entry field moved from ${initial.top} to ${current.top}`,
  );
}

void test("Russian phone shows priority below the entry at 100% and 160%", async () => {
  await openRussianPhone();
  await waitText(overview.sh.pr);
  for (const percent of [100, 160]) {
    assert.equal(
      await evaluate(`(() => {
        document.documentElement.style.fontSize = '${percent}%';
        const entries = [...document.querySelectorAll('.phone-week-record button[data-priority="true"]')]
          .filter(entry => entry.checkVisibility());
        return entries.length > 0 && entries.every(entry => {
          const status = entry.nextElementSibling;
          if (!status?.matches('[data-record-status]') || !status.checkVisibility()) return false;
          if (entry.getAttribute('aria-describedby') !== status.id) return false;
          const [word, priority] = status.innerText.trim().split(' · ');
          if (!word || priority !== ${JSON.stringify(overview.sh.pr)}) return false;
          const range = document.createRange();
          range.selectNodeContents(status);
          const mark = range.getBoundingClientRect();
          return mark.width > 0 && mark.height > 0 && mark.left >= 0 && mark.right <= innerWidth &&
            mark.top >= entry.getBoundingClientRect().bottom;
        });
      })()`),
      true,
      `Priority position at ${percent}%`,
    );
  }
});

void test("Russian phone keeps the field and save line steady across two saves at 160%", async () => {
  await openRussianPhone();
  assert.equal(await evaluate(FOCUS_CLEARS_BAR), true);
  await evaluate("document.documentElement.style.fontSize='160%'; true");
  await waitAutosaveStatus(header.autosave.overviewAllSaved);
  assert.equal(await visiblePhoneText(), week.week.savedShort);
  const name = entryForm(RECORD_PRODUCT);
  const form = { role: "form", name, css: `form[aria-label=${JSON.stringify(name)}]` };
  const initial = await phoneLayout();
  for (const text of ["E2E first update", "E2E next update"]) {
    await POINTER.focus({ role: "textbox", name: entryLine(RECORD_PRODUCT) });
    await command(["keyboard", "type", text]);
    await waitScope(form);
    assert.equal(await evaluate(FOCUS_CLEARS_BAR), true);
    assert.equal(await visiblePhoneText(), week.week.pendingShort);
    await assertPhoneLayout(initial);
    await POINTER.saveEntry(form);
    await waitClosed(form);
    await waitAutosaveStatus(header.autosave.overviewAllSaved);
    await waitText(text);
    assert.equal(await visiblePhoneText(), week.week.savedShort);
    assert.equal(refsByRole(await snapshot(), "button", header.header.undo).length, 0);
    await assertPhoneLayout(initial);
  }
});

const SAVE_NOTICE_VISIBLE = `(() => {
  const message = document.querySelector('[data-testid="overview-save-state"]');
  const text = message.parentElement.parentElement;
  const line = text.parentElement;
  const range = document.createRange();
  range.selectNodeContents(text);
  const box = range.getBoundingClientRect();
  const bar = document.querySelector('.lead-week-actions').getBoundingClientRect();
  return message.checkVisibility() && text.clientWidth >= 155 &&
    [text, line].every(el => el.scrollHeight <= el.clientHeight + 1 &&
      el.scrollWidth <= el.clientWidth + 1) &&
    box.top >= 0 && box.bottom <= bar.top && box.left >= 0 && box.right <= innerWidth;
})()`;

for (const offline of [false, true]) {
  const status = offline
    ? "You’re offline — changes will save when the connection returns"
    : "Some changes are not saved";
  void test(`the phone shows the whole save notice and edit hint: ${status}`, async () => {
    await openDraft(360, 800);
    await startActivityUpdate("E2E save notice");
    try {
      if (offline) await setOffline(true);
      else await command(["network", "route", SAVE_ROUTE, "--abort"]);
      await clickIn(ADD_FORM, "Save");
      await waitAutosaveStatus(status);
      for (const percent of [100, 160]) {
        await evaluate(`document.documentElement.style.fontSize = '${percent}%';
          document.querySelector('.lead-week-header').scrollIntoView({behavior:'instant'}); true`);
        await waitText("Save or discard the open change before using report actions.");
        assert.equal(await evaluate(SAVE_NOTICE_VISIBLE), true, `${status} at ${percent}%`);
      }
    } finally {
      if (offline) await setOffline(false);
      else await command(["network", "unroute", SAVE_ROUTE]);
    }
  });
}

void test("typed text stays on the page while offline", async () => {
  await openDraft(1440, 900);
  const label = entryLabel(LEAD_FORM_FIXTURE.activityName);
  const text = "E2E offline week entry";
  try {
    await setOffline(true);
    await openEntry(LEAD_FORM_FIXTURE.activityName);
    await findRole("textbox", label, { action: "fill", text });
    await waitScope(WEEK_HEADING);
    assert.ok((await snapshot()).snapshot.includes(text));
  } finally {
    await setOffline(false);
  }
});

void test("the head at the lead address gets the quiet head report header", async () => {
  const session = headSession();
  await loginAsHead(session);
  await open(`/reporter/report/${LEAD_FORM_FIXTURE.reportId}`, session);
  await command(["wait", "--fn", "Boolean(document.querySelector('main h1'))"], session);
  const found = await command(
    [
      "eval",
      `JSON.stringify({
        weekActions: Boolean(document.querySelector('.lead-week-actions')),
        accent: Boolean(document.querySelector('[data-testid=nav-accent]')),
        identity: document.querySelector('[data-testid=nav-identity]')?.tagName !== 'BUTTON',
        identityShown: Boolean(document.querySelector('[data-testid=nav-identity]')),
      })`,
    ],
    session,
  );
  assert.deepEqual(JSON.parse(String(found.result)), {
    weekActions: false,
    accent: false,
    identity: false,
    identityShown: true,
  });
});

const FIRST_FIX = "[data-blocking-issues] > li";
const FIX_TOP = `document.querySelector('${FIRST_FIX}').getBoundingClientRect().top`;

void test("a visible first fix keeps its position on every desktop press", async () => {
  await openDraft(1440, 900);
  await openReviewStep();
  await command(["wait", "--fn", `Boolean(document.querySelector('${FIRST_FIX}'))`]);
  await evaluate(`(() => {
    const item = document.querySelector('${FIRST_FIX}');
    const port = item.closest('.lead-completion-scrollport');
    port.scrollTop += item.getBoundingClientRect().top - 600;
    return true;
  })()`);
  const before = await evaluate(FIX_TOP);
  assert.ok(typeof before === "number" && before > 200 && before < 800);
  for (const press of [1, 2]) {
    await command(["click", '[data-testid="lead-completion-submit"]']);
    await command([
      "wait",
      "--fn",
      `document.activeElement === document.querySelector('${FIRST_FIX}')`,
    ]);
    const after = await evaluate(FIX_TOP);
    assert.ok(
      typeof after === "number" && Math.abs(after - before) <= 1,
      `Fix moved on press ${press}`,
    );
  }
});

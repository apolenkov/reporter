import assert from "node:assert/strict";

import { type ReportAssistantOutcome, ROLE_LABEL } from "@weeklyreport/shared";

import { PROD_CRM_360 } from "../../prisma/seeds/simple/seed-simple.ids.js";
import { DEMO_STAGE_ASSIGNMENTS } from "../../prisma/seeds/simple/seed-simple/seed-simple.stages.js";
import { E2E_BASE_URL } from "../setup/environment/base-url.js";
import { openLeadReport } from "./access.js";
import {
  command,
  fill,
  findRole,
  getAttr,
  getText,
  getUrl,
  isVisible,
  refsByRole,
  reload,
  snapshot,
  waitText,
} from "./browser.js";
import { assertFocused } from "./focus.js";
import {
  continueToWriteStep,
  entryLabel,
  LEAD_FORM_FIXTURE,
  oneRef,
  openEntry,
  saveDraft,
  scopeCount,
  scopedRef,
  scopeSnapshot,
  waitAutosaveStatus,
  waitButton,
  waitClosed,
  waitScope,
  waitSnapshot,
} from "./helpers.js";
import { openWeekMore } from "./week-page.js";

const RETRY_REPORT_CHAT_AVAILABILITY_CHECK = "Retry report chat availability check";
const RETRY_OPEN_WORK = "Retry open work";
const REPORT_CHAT_UNAVAILABLE = "Report chat unavailable";
const OPEN_REPORT_CHAT = "Open report chat";

export const AVAILABILITY_ROUTE = "**/trpc/*ai.availability*";

export const SINGLE_AVAILABILITY_ROUTE = "**/trpc/ai.availability?*";

const OPEN_WORK_ROUTE = "**/trpc/*leadForm.openWork*";

export const ASSISTANT_ROUTE = "**/trpc/*leadForm.assistant*";

export const DRAFT_ROUTE = "**/trpc/*reports.saveDraft*";

export const FILL_ROUTE = "**/trpc/*leadForm.fillFrom*";

const WRITE_ROUTE =
  /reports\.(saveDraft|submit)|leadForm\.(resolvePlan|restorePlan|promotePlan|fillFrom|requestReopen)/u;

export const QUESTION = "What is the current product status?";

// The canonical label is styled uppercase; match its AX name with case folding.
export const QUESTION_FIELD = /^Your question$/iu;

export const SOURCE_NAME = `S1E2E previous period · ${LEAD_FORM_FIXTURE.productName}`;

// Frozen published history includes the demo assignments and the overlay product.
export const SOURCE_PRODUCT_COUNT =
  new Set(
    DEMO_STAGE_ASSIGNMENTS.filter(
      (assignment) => assignment.userId === LEAD_FORM_FIXTURE.leadId,
    ).map((assignment) => assignment.projectId),
  ).size + 1;

// The earlier-open-work register rests as one collapsed disclosure line.
const EARLIER_OPEN_WORK = /^\d+ earlier open items?$/u;

export const PENDING_REVIEW = "1 to review";

// Submit carries the open blocker count and stays aria-disabled until it is 0.
export const SUBMIT_BLOCKED = /^Submit · \d+ to fix$/u;

export const ARCHIVED_FILL_HINT =
  "No submitted reports in open periods. Show closed (archived) report periods to see more.";

const NOTHING_OMITTED = {
  risks: 0,
  decisions: 0,
  unknown: false,
} as const;

export const ANSWER: ReportAssistantOutcome = {
  kind: "ok",
  answerMarkdown:
    "## E2E grounded answer\n\n- Delivery remains on track.\n- The next commitment is visible.",
  citations: [
    {
      sourceId: "S1",
      reportId: LEAD_FORM_FIXTURE.previousReportId,
      periodLabel: "E2E previous period",
      authorName: LEAD_FORM_FIXTURE.leadName,
      subjectName: LEAD_FORM_FIXTURE.productName,
      recordKind: "item",
    },
  ],
  metadata: { truncated: false, insufficientEvidence: false },
  coverage: NOTHING_OMITTED,
};

export function record(value: unknown): Record<string, unknown> {
  assert(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
}

export async function refFor(role: string, name: string | RegExp): Promise<string> {
  const data = await snapshot();
  const refs = refsByRole(data, role, name);
  const observedNames = Object.values(data.refs)
    .filter((entry) => entry.role === role)
    .map((entry) => entry.name);
  assert.equal(
    refs.length,
    1,
    `Expected one ${role} named ${String(name)}; observed ${JSON.stringify(observedNames)}`,
  );
  const ref = refs.at(0);
  assert(ref);
  return ref;
}

export async function clickScoped(
  scope: { role: string; name: string | RegExp },
  role: string,
  name: string,
): Promise<void> {
  await command(["click", await scopedRef(scope, { role, name })]);
}

// A carried item rests as "Status not set"; the status icon is its one primary
// control, so focus must land on that control inside the item's own week group.
export async function assertStatusFocused(text: string): Promise<void> {
  const expected = JSON.stringify(text);
  await command([
    "wait",
    "--fn",
    `(() => { const active = document.activeElement; return active?.getAttribute('aria-label') === 'Status not set' && (active.parentElement?.textContent ?? '').includes(${expected}); })()`,
  ]);
}

async function openEarlierWork(): Promise<void> {
  // <summary> exposes no snapshot ref, so the summary is found by role and name.
  const data = await waitSnapshot(
    (observed) => scopeCount(observed, "DisclosureTriangle", EARLIER_OPEN_WORK) === 1,
    "Expected the collapsed earlier open work disclosure",
  );
  const name = /DisclosureTriangle "(\d+ earlier open items?)"/u.exec(data.snapshot)?.[1];
  assert(name, "Missing earlier open work summary name");
  await findRole("DisclosureTriangle", name, { action: "click" });
  await waitText("E2E paused work");
}

export async function valueOf(role: string, name: string | RegExp): Promise<string> {
  const data = await command(["get", "value", await refFor(role, name)]);
  assert.equal(typeof data.value, "string");
  return String(data.value);
}

export async function requests(): Promise<Record<string, unknown>[]> {
  const data = await command(["network", "requests"]);
  assert(Array.isArray(data.requests), "Missing captured network requests");
  return data.requests.map(record);
}

export async function fillRequests(): Promise<Record<string, unknown>[]> {
  return (await requests()).filter(
    (request) =>
      request.method === "POST" &&
      typeof request.url === "string" &&
      request.url.includes("leadForm.fillFrom"),
  );
}

export async function clearRequests(): Promise<void> {
  await requests();
  await command(["network", "requests", "--clear"]);
}

export async function assertNoReportWrites(): Promise<void> {
  const writes = (await requests()).filter(
    (request) =>
      request.method === "POST" && typeof request.url === "string" && WRITE_ROUTE.test(request.url),
  );
  assert.deepEqual(writes, [], "Read-only controls must not write the report");
}

export async function assistantRequests(): Promise<Record<string, unknown>[]> {
  return (await requests()).filter(
    (request) =>
      request.method === "POST" &&
      typeof request.url === "string" &&
      request.url.includes("leadForm.assistant"),
  );
}

export async function assertSingletonAssistantCalls(count: number): Promise<void> {
  const calls = await assistantRequests();
  assert.equal(calls.length, count);
  for (const request of calls) {
    assert.equal(typeof request.url, "string");
    assert.equal(new URL(String(request.url)).pathname, "/trpc/leadForm.assistant");
  }
}

export async function stubAssistant(outcome: ReportAssistantOutcome): Promise<void> {
  // POST batches are separate from GET report reads. Every assistant URL is
  // fulfilled, so an unexpected mixed mutation batch also cannot reach a provider.
  await command(["network", "unroute", ASSISTANT_ROUTE]);
  await command([
    "network",
    "route",
    ASSISTANT_ROUTE,
    "--body",
    JSON.stringify([{ result: { data: { json: outcome } } }]),
  ]);
}

// The report chat lives inside the closed "⋯" menu of the week page.
/** Reopens "⋯" while waiting: a reload can settle after the first reveal and leave it closed. */
export async function revealAndWaitButton(name: string): Promise<void> {
  await waitSnapshot(async (data) => {
    if (refsByRole(data, "button", name).length > 0) return true;
    await openWeekMore();
    return false;
  }, `Expected button ${name} in the more menu`);
}

export async function availabilityFailed(): Promise<void> {
  await openLeadReport();
  await requests();
  await command(["network", "route", ASSISTANT_ROUTE, "--abort"]);
  await command(["network", "route", AVAILABILITY_ROUTE, "--abort"]);
  // Both reads use httpBatchLink, so whether availability shares a batch with
  // the open-work read depends on render timing. Abort the open-work read too
  // so its failure is always driven, never inherited from a sibling batch.
  await command(["network", "route", OPEN_WORK_ROUTE, "--abort"]);
  // Reload the settled report once with the read faults installed. Its login
  // redirect can otherwise replace the document while the recovery UI is open.
  await reload();
  await continueToWriteStep();
  await revealAndWaitButton(RETRY_REPORT_CHAT_AVAILABILITY_CHECK);
  await waitButton(RETRY_OPEN_WORK);
  await findRole("button", RETRY_REPORT_CHAT_AVAILABILITY_CHECK, { action: "text" });
  const unavailable = await refFor("button", REPORT_CHAT_UNAVAILABLE);
  assert.equal(await getAttr(unavailable, "aria-disabled"), "true");
  await refFor("button", RETRY_OPEN_WORK);
  await command(["network", "unroute", AVAILABILITY_ROUTE]);
  await command(["network", "unroute", OPEN_WORK_ROUTE]);
  // Recover the open-work register through its own UI retry; no fake report
  // response is used by the chat stub.
  await findRole("button", RETRY_OPEN_WORK, { action: "click" });
  await openEarlierWork();
  await waitText(LEAD_FORM_FIXTURE.currentText);
  // Work on the page closes the more menu that holds the chat controls.
  await openWeekMore();
}

export async function routeAvailability(
  availability: "available" | "not_configured",
): Promise<void> {
  await command(["network", "unroute", SINGLE_AVAILABILITY_ROUTE]);
  await command([
    "network",
    "route",
    SINGLE_AVAILABILITY_ROUTE,
    "--body",
    JSON.stringify([{ result: { data: { json: { availability } } } }]),
  ]);
}

export async function stubAvailability(
  availability: "available" | "not_configured",
): Promise<void> {
  await routeAvailability(availability);
  await findRole("button", RETRY_REPORT_CHAT_AVAILABILITY_CHECK, { action: "click" });
  if (availability === "not_configured") {
    await command([
      "wait",
      "--fn",
      "!Array.from(document.getElementsByTagName('button')).some(button => button.getAttribute('aria-label') === 'Retry report chat availability check')",
    ]);
  }
  await waitButton(availability === "available" ? OPEN_REPORT_CHAT : REPORT_CHAT_UNAVAILABLE);
  await findRole(
    "button",
    availability === "available" ? OPEN_REPORT_CHAT : REPORT_CHAT_UNAVAILABLE,
    { action: "text" },
  );
  const calls = (await requests()).filter(
    (request) => typeof request.url === "string" && request.url.includes("ai.availability"),
  );
  const last = calls.at(-1);
  assert(last && typeof last.url === "string");
  assert.equal(new URL(last.url).pathname, "/trpc/ai.availability");
}

export async function openConfiguredChat(): Promise<void> {
  await availabilityFailed();
  await stubAvailability("available");
  await clearRequests();
  await openWeekMore();
  await findRole("button", OPEN_REPORT_CHAT, { action: "click" });
  await waitScope({ role: "dialog", name: "Report chat" });
  await findRole("dialog", "Report chat", { action: "text" });
}

export async function askQuestion(question = QUESTION): Promise<void> {
  await fill("Your question", question);
  await findRole("button", "Ask report chat", { action: "click" });
}

/** The week page keeps Sign out in the menu that opens from the person's name. */
export async function signOutToLogin(): Promise<void> {
  if (refsByRole(await snapshot(), "button", "Sign out").length === 0) {
    // The server page shows the name before its menu can open.
    await command([
      "wait",
      "--fn",
      "document.querySelector('[data-testid=nav-identity]:enabled') !== null",
    ]);
    await command(["click", await refFor("button", /— Menu$/u)]);
    await waitButton("Sign out");
  }
  await findRole("button", "Sign out", { action: "click" });
  await command(["wait", "--url", `${E2E_BASE_URL}/`]);
  await waitText(ROLE_LABEL.lead);
  await waitScope({ role: "list", name: "Sign in as" });
  await findRole("link", ROLE_LABEL.lead, { action: "text" });
}

export async function addMarker(text: string): Promise<void> {
  await openEntry(LEAD_FORM_FIXTURE.activityName);
  const form = {
    role: "form",
    name: `Add item for ${LEAD_FORM_FIXTURE.activityName}, current week`,
  };
  await command([
    "fill",
    oneRef(await snapshot(), "textbox", entryLabel(LEAD_FORM_FIXTURE.activityName)),
    text,
  ]);
  await waitScope(form);
  await command(["click", await scopedRef(form, { role: "button", name: "Save" })]);
  await waitClosed(form);
  await waitButton(`${text}: Edit text, This week`);
  await findRole("button", `${text}: Edit text, This week`, { action: "text" });
  await saveDraft();
}

export async function openFillConfirmation(): Promise<{
  role: string;
  name: RegExp;
}> {
  // The Fill trigger lives in the header; scroll it into view first.
  await command([
    "eval",
    `(() => {
      const scrollport = document.querySelector('[data-testid="lead-completion-scrollport"]');
      if (!(scrollport instanceof HTMLElement)) throw new Error('Missing Lead completion scrollport');
      scrollport.scrollTo({ top: 0, behavior: 'instant' });
    })()`,
  ]);
  await command([
    "wait",
    "--fn",
    `document.querySelector('[data-testid="lead-completion-scrollport"]')?.scrollTop === 0`,
  ]);
  await openWeekMore();
  await findRole("button", "Fill from most recent submitted period", { action: "click" });
  const name = /^Fill from .+\?$/u;
  const data = await waitScope({ role: "alertdialog", name });
  assert.equal(scopeCount(data, "alertdialog", name), 1);
  assert.match(
    scopeSnapshot(data, "alertdialog", name).snapshot,
    /Items for this week, risks and decisions will be replaced\. Priorities are not carried over\./u,
  );
  return { role: "alertdialog", name };
}

export async function waitForFilledProduct(): Promise<void> {
  const scope = {
    role: "article",
    name: `Product ${LEAD_FORM_FIXTURE.productName}`,
  };
  await waitScope(scope);
}

// A status choice has no open input, so a failed draft write leaves the change
// unsaved while the Fill trigger stays enabled.
export async function createUnsavedStatus(): Promise<void> {
  await command(["network", "route", DRAFT_ROUTE, "--abort"]);
  await clickScoped(
    {
      role: "article",
      name: `Product ${LEAD_FORM_FIXTURE.carriedProductName}`,
    },
    "button",
    "Status not set",
  );
  await findRole("menuitem", "In progress", { action: "click" });
  await waitAutosaveStatus("Some changes are not saved");
  await assertUnsavedStatusRetained();
}

export async function assertUnsavedStatusRetained(): Promise<void> {
  const data = await snapshot();
  assert.equal(
    refsByRole(
      data,
      "button",
      new RegExp(
        String.raw`^Choose outcome: ${LEAD_FORM_FIXTURE.carriedText}\. Status: In progress`,
        "u",
      ),
    ).length,
    1,
  );
}

export async function requestOverwrite(): Promise<void> {
  const confirmation = await openFillConfirmation();
  await clickScoped(confirmation, "button", "Replace & fill");
  await waitScope({ role: "alertdialog", name: "Overwrite unsaved changes?" });
  await findRole("alertdialog", "Overwrite unsaved changes?", { action: "text" });
}

/** The one readiness link that points at the missing Current Week entry. */
async function readinessEntryLink(expectedHref: string): Promise<string> {
  const readiness = scopeSnapshot(await snapshot(), "region", "Before you submit");
  const matchingLinks: string[] = [];
  for (const ref of refsByRole(readiness, "link")) {
    if ((await getAttr(ref, "href")) === expectedHref) matchingLinks.push(ref);
  }
  assert.equal(matchingLinks.length, 1);
  const link = matchingLinks.at(0);
  assert(link);
  return link;
}

export async function focusMissingCurrent(): Promise<void> {
  const expectedHref = `#add:product:${PROD_CRM_360}`;
  const link = await readinessEntryLink(expectedHref);
  assert.equal(
    await getText(link),
    "Product Каталог товаров needs at least one Current Week item.",
  );
  await command(["click", link]);
  const entryName = "Add what happened — Каталог товаров, This week";
  await command([
    "wait",
    "--fn",
    `document.activeElement?.getAttribute('aria-label') === ${JSON.stringify(entryName)}`,
  ]);
  await assertFocused(entryName);
  assert.equal(new URL(await getUrl()).hash, expectedHref);
  const entryVisible = await isVisible(
    await scopedRef(
      { role: "article", name: "Product Каталог товаров" },
      { role: "textbox", name: entryName },
    ),
  );
  assert.equal(entryVisible, true);
}

export const RECOVERIES = [
  {
    outcome: { kind: "invalid_plan" },
    action: "Edit question",
    message: "I could not turn that into a safe report search.",
    retry: false,
  },
  {
    outcome: { kind: "ai_not_configured" },
    action: "Edit question",
    message: "The report assistant is not configured yet.",
    retry: false,
  },
  {
    outcome: { kind: "no_results", coverage: NOTHING_OMITTED },
    action: "Ask another question",
    message: "No matching report records were found",
    retry: false,
  },
  {
    outcome: { kind: "result_set_too_large" },
    action: "Narrow question",
    message: "That question matches too many records.",
    retry: false,
  },
  {
    outcome: { kind: "semantic_index_pending" },
    action: "Check again",
    message: "The semantic index is still catching up.",
    retry: true,
  },
  {
    outcome: { kind: "provider_unavailable" },
    action: "Try again",
    message: "The AI service is temporarily unavailable.",
    retry: true,
  },
  {
    outcome: { kind: "resource_limited", retryAfterSeconds: 1 },
    action: "Try again",
    message: "The report assistant is busy.",
    retry: true,
  },
] as const satisfies readonly {
  outcome: ReportAssistantOutcome;
  action: string;
  message: string;
  retry: boolean;
}[];

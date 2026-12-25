// Shared machinery of the criteria run: the results file, the Russian labels
// taken from the shipped dictionaries, and the browser sessions. A reworded
// control keeps its scenario because every name here comes from the ru JSON.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { type AppLocale, LOCALE_COOKIE, type Role, THEME_COOKIE } from "@weeklyreport/shared";

import adminCore from "../../apps/web/src/i18n/messages/ru/admin-core.json" with { type: "json" };
import adminCatalog from "../../apps/web/src/i18n/messages/ru/admin-core-catalog.json" with { type: "json" };
import adminPeriod from "../../apps/web/src/i18n/messages/ru/admin-period.json" with { type: "json" };
import common from "../../apps/web/src/i18n/messages/ru/common.json" with { type: "json" };
import headDashboard from "../../apps/web/src/i18n/messages/ru/head-dashboard.json" with { type: "json" };
import headReports from "../../apps/web/src/i18n/messages/ru/head-reports.json" with { type: "json" };
import reviewLabels from "../../apps/web/src/i18n/messages/ru/lead-records-review.json" with { type: "json" };
import { E2E_BASE_URL } from "../setup/environment/base-url.js";
import { type ShotBrowser } from "./browser-runner.js";
import { devLoginPath, type ShotTheme, shotUrl } from "./screen-catalog.js";

export const LABELS = {
  adminTitle: adminCore.shell.title,
  adminUsers: {
    tab: adminCore.users.title,
    add: adminCore.users.add,
    addTitle: adminCore.users.addTitle,
    lastName: adminCore.users.fieldLastName,
    firstName: adminCore.users.fieldFirstName,
    email: adminCore.users.fieldEmail,
    save: adminCore.users.saveChanges,
    toastSaved: adminCore.users.toastSaved,
  },
  adminProducts: {
    tab: adminCatalog.products.title,
    add: adminCatalog.products.add,
    name: adminCatalog.products.fieldName,
    reporter: adminCatalog.products.fieldReporter,
    save: adminCatalog.products.saveChanges,
  },
  adminReopen: {
    confirmTitle: adminPeriod.confirm.reopenTitle,
    confirmButton: adminPeriod.confirm.reopenLabel,
  },
  headReport: {
    viewAria: headReports.page.viewAria,
    report: headReports.page.report,
    slides: headReports.page.slides,
    filterSubmitted: headReports.page.filterSubmitted,
    filterAll: headReports.page.filterAll,
  },
  headDashboard: {
    queue: headDashboard.queue.title,
    sendReminder: headDashboard.alert.sendReminder,
    dispatchQueued: headDashboard.alert.dispatchQueued,
  },
  review: {
    feedback: reviewLabels.review.leadFeedback.sectionLabel,
    reason: reviewLabels.review.requestChanges.reasonLabel,
    requestTitle: reviewLabels.review.requestChanges.title,
    verdictChanges: reviewLabels.review.verdict.changes,
  },
  stale: {
    data: common.staleData,
    retry: common.actions.retry,
  },
  blocked: common.statuses.blocked,
  atRisk: common.statuses.atRisk,
} as const;

const CRITERIA_LOCALE: AppLocale = "ru";

const POLL_MS = 500;
const WAIT_MS = 30_000;
const VIEWPORT_HEIGHT = 900;
const REASON_LIMIT = 400;
const PRODUCTS_TAB_WIDTH = 1440;
const DETAIL_LIMIT = 200;

interface Row {
  readonly card: string;
  readonly criterion: string;
  readonly shots: readonly string[];
  readonly measured: unknown;
  readonly pass: boolean;
}

export interface ResultsApi {
  readonly lines: string[];
  readonly row: (entry: Row) => void;
  readonly check: (
    card: string,
    criterion: string,
    work: () => Promise<readonly string[]>,
  ) => Promise<void>;
  readonly save: () => Promise<void>;
}

function failRow(card: string, criterion: string, error: unknown): Row {
  const reason = error instanceof Error ? error.message : String(error);
  return {
    card,
    criterion,
    shots: [],
    measured: { reason: reason.slice(0, REASON_LIMIT) },
    pass: false,
  };
}

/** The results.tsv recorder: one line per criterion, crash-safe per criterion. */
function formatRow(entry: Row): string {
  const measured =
    typeof entry.measured === "string" ? entry.measured : JSON.stringify(entry.measured ?? null);
  const shot = entry.shots.length > 0 ? entry.shots.join(" ") : "—"; // allow-cyrillic: verdict separator
  const verdict = entry.pass ? "да" : "нет"; // allow-cyrillic: verdict words are the file format
  return [entry.card, entry.criterion, shot, measured.replaceAll("\n", " "), verdict].join("\t");
}

export function createResults(directory: string): ResultsApi {
  const lines: string[] = [];
  const row = (entry: Row): void => {
    lines.push(formatRow(entry));
  };
  return {
    lines,
    row,
    check: async (card, criterion, work): Promise<void> => {
      try {
        await work();
      } catch (error: unknown) {
        row(failRow(card, criterion, error));
      }
    },
    save: async (): Promise<void> => {
      await writeFile(join(directory, "results.tsv"), `${lines.join("\n")}\n`, "utf8");
    },
  };
}

export type Results = ResultsApi;

export interface Ref {
  readonly role: string;
  readonly name?: string;
}

export interface PageSnapshot {
  readonly text: string;
  readonly refs: Readonly<Record<string, Ref>>;
}

export type Ready = (snap: PageSnapshot) => boolean;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toRef(value: unknown): Ref {
  assert(isRecord(value) && typeof value.role === "string", "Invalid browser snapshot ref");
  return typeof value.name === "string"
    ? { role: value.role, name: value.name }
    : { role: value.role };
}

/** The accessibility snapshot with its element references. */
export async function pageSnapshot(browser: ShotBrowser): Promise<PageSnapshot> {
  const data = await browser.run(["snapshot"]);
  assert(typeof data.snapshot === "string", "Invalid browser snapshot text");
  assert(isRecord(data.refs), "Invalid browser snapshot refs");
  const refs: Record<string, Ref> = {};
  for (const [ref, value] of Object.entries(data.refs)) refs[ref] = toRef(value);
  return { text: data.snapshot, refs };
}

function nameMatches(value: Ref, name?: string | RegExp): boolean {
  if (name === undefined) return true;
  if (value.name === undefined) return false;
  if (typeof name === "string") return value.name.replaceAll(/\s+/gu, " ").trim() === name;
  return name.test(value.name);
}

/** Every [ref, entry] pair of a role matching the name; refs are "e42"-style. */
export function refsWith(
  snap: PageSnapshot,
  role: string,
  name?: string | RegExp,
): [string, Ref][] {
  return Object.entries(snap.refs).filter(
    ([, value]) => value.role === role && nameMatches(value, name),
  );
}

function firstRef(snap: PageSnapshot, role: string, name?: string | RegExp): string | undefined {
  const [first] = refsWith(snap, role, name);
  return first === undefined ? undefined : `@${first[0]}`;
}

/** Waits until a predicate over a fresh snapshot holds; throws with the label if not. */
export async function waitSnap(
  browser: ShotBrowser,
  label: string,
  ready: Ready,
): Promise<PageSnapshot> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const snap = await pageSnapshot(browser);
    if (ready(snap)) return snap;
    assert(Date.now() < deadline, `Snapshot never showed ${label}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

/** The first reference of a role and name, as "@e42"; waits for it to appear. */
export async function waitRef(
  browser: ShotBrowser,
  label: string,
  want: { role: string; name?: string | RegExp },
): Promise<string> {
  const snap = await waitSnap(
    browser,
    label,
    (observed) => refsWith(observed, want.role, want.name).length > 0,
  );
  const ref = firstRef(snap, want.role, want.name);
  assert(ref, `Unreachable: no ${want.role} named ${label}`);
  return ref;
}

export async function evalIn<T>(browser: ShotBrowser, script: string): Promise<T> {
  const data = await browser.run(["eval", script]);
  return data.result as T;
}

/** Waits for a page-side expression; every measurement starts from a ready page. */
export async function waitFn(browser: ShotBrowser, script: string, label: string): Promise<void> {
  try {
    await browser.run(["wait", "--fn", script, "--timeout", String(WAIT_MS)]);
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Page never reached ${label}: ${reason.slice(0, DETAIL_LIMIT)}`, {
      cause: error,
    });
  }
}

const SHELL_READY =
  "Boolean(document.querySelector('[data-testid=nav-identity]')) && !document.querySelector('main :is(.skeleton, .animate-pulse)')";

/** Signs the role in through dev-login and sets the Russian locale. */
export async function signIn(browser: ShotBrowser, role: Role): Promise<void> {
  await browser.run(["cookies", "set", LOCALE_COOKIE, CRITERIA_LOCALE, "--url", E2E_BASE_URL]);
  await browser.run(["open", shotUrl(E2E_BASE_URL, devLoginPath(role))]);
  await waitFn(browser, SHELL_READY, `${role} shell`);
}

export async function setTheme(browser: ShotBrowser, theme: ShotTheme): Promise<void> {
  await browser.run(["cookies", "set", THEME_COOKIE, theme, "--url", E2E_BASE_URL]);
}

/** Switches the interface language through the same cookie the app reads. */
export async function setLocale(browser: ShotBrowser, locale: AppLocale): Promise<void> {
  await browser.run(["cookies", "set", LOCALE_COOKIE, locale, "--url", E2E_BASE_URL]);
}

/** Opens a path in the given viewport and waits for the loaded shell. */
export async function openAt(browser: ShotBrowser, path: string, width: number): Promise<void> {
  await browser.run(["set", "viewport", String(width), String(VIEWPORT_HEIGHT)]);
  await browser.run(["open", shotUrl(E2E_BASE_URL, path)]);
  await waitFn(browser, SHELL_READY, `shell at ${path}`);
}

export async function shoot(
  browser: ShotBrowser,
  directory: string,
  name: string,
): Promise<string> {
  const file = `${name}.png`;
  await browser.run(["screenshot", "--full", join(directory, file)]);
  return file;
}

/** Chooses the first lead in the reporter combobox when the dialog shows one. */
async function pickReporter(admin: ShotBrowser): Promise<void> {
  const dialog = await pageSnapshot(admin);
  const [combo] = refsWith(dialog, "combobox", LABELS.adminProducts.reporter);
  if (!combo) return;
  await admin.run(["click", `@${combo[0]}`]);
  const opened = await waitSnap(
    admin,
    "reporter options",
    (observed) =>
      refsWith(observed, "option").length > 0 || refsWith(observed, "menuitem").length > 0,
  );
  const [option] = [...refsWith(opened, "option"), ...refsWith(opened, "menuitem")];
  if (option) await admin.run(["click", `@${option[0]}`]);
}

/**
 * Creates one catalog product through the admin products tab, so its long
 * Russian name reaches the lead form, the report cards and Trends.
 */
export async function createCatalogProduct(
  admin: ShotBrowser,
  name: string,
): Promise<{ created: boolean; reason: string }> {
  try {
    await openAt(admin, "/admin?tab=products", PRODUCTS_TAB_WIDTH);
    await admin.run([
      "click",
      await waitRef(admin, "add-product", { role: "button", name: LABELS.adminProducts.add }),
    ]);
    await admin.run(["find", "label", LABELS.adminProducts.name, "fill", name, "--exact"]);
    await pickReporter(admin);
    await admin.run([
      "click",
      await waitRef(admin, "product save", { role: "button", name: LABELS.adminProducts.save }),
    ]);
    await waitSnap(
      admin,
      "product dialog closed",
      (observed) => refsWith(observed, "dialog").length === 0,
    );
    return { created: true, reason: "создан" }; // allow-cyrillic: report value for the owner
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    return { created: false, reason: reason.slice(0, REASON_LIMIT) };
  }
}

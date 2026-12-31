// Layout-stability run: does the screen jump when a role switches sections
// and tabs? For each of the four roles at 1440 and 360 the scenario walks the
// top menu by clicking (through the mobile menu on a phone) and the tabs
// inside the pages, and writes one line per measure to layout.tsv in
// $SHOTS_DIR: role, width, from, to, what, was, became, difference. After a
// click the run waits for the transition and for the settled page, resets the
// scroll to the top and takes getBoundingClientRect().top of the header, the
// heading and the first block under the heading or the tabs, plus the header
// height, the menu position and the left edge of the heading, where a
// scrollbar can shift it. Rows remain diagnostic. Before resetting scroll,
// check the desktop frame on the Head's Dashboard → History → Status path
// where navigation must leave the complete header visible.
import assert from "node:assert/strict";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { type Role, ROLE_HOME_PATH } from "@weeklyreport/shared";

import common from "../../../apps/web/src/i18n/messages/ru/common.json" with { type: "json" };
import headDashboard from "../../../apps/web/src/i18n/messages/ru/head-dashboard.json" with { type: "json" };
import headReports from "../../../apps/web/src/i18n/messages/ru/head-reports.json" with { type: "json" };
import leadReview from "../../../apps/web/src/i18n/messages/ru/lead-records-review.json" with { type: "json" };
import nav from "../../../apps/web/src/i18n/messages/ru/nav.json" with { type: "json" };
import { verifyInstalledAgentBrowser } from "../../setup/environment/agent-browser-version.js";
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { pageValue } from "../../setup/environment/page-value.js";
import {
  type BrowserConfig,
  createBrowserConfig,
  disposeBrowserConfig,
  openSession,
  type ShotBrowser,
} from "../browser-runner.js";
import { evalIn, signIn, waitFn } from "../criteria-support.js";
import { SHOTS_DIR_ENV, shotsDirectory, shotUrl } from "../screen-catalog.js";
import { pressedIs } from "./layout-probe.js";

const VIEWPORT_HEIGHT = 900;
const PHONE_WIDTH = 360;
const WIDE_WIDTH = 1440;
const DESKTOP_MENU_MIN_PX = 1280;
const JUMP_LIMIT_PX = 1;
const TEST_TIMEOUT_MS = 60 * 60_000;
const VERSION_TIMEOUT_MS = 60_000;
const ADMIN_ROUTE = "/admin";
const ADMIN_TAB_PICKER = 'button[aria-labelledby="admin-tab-picker-label admin-tab-picker-value"]';

/** The app shell settled: text in main, no skeleton, no open menu or sheet. */
const AFTER_READY =
  `Boolean(document.querySelector('[data-testid=nav-identity]:enabled'))` +
  ` && Boolean(document.querySelector('main')?.textContent.trim())` +
  ` && !document.querySelector('main :is(.skeleton, .animate-pulse)')` +
  ` && !document.querySelector('[role=dialog], [role=menu]')` +
  ` && ![...document.querySelectorAll('button[aria-pressed]')].some((button) => button.disabled)`;

/** The mobile sheet carries its own navigation with the same links. */
const MOBILE_NAV = `nav[aria-label=${JSON.stringify(nav.menu.mobileNavigation)}]`;
const DESKTOP_NAV = `header nav[aria-label=${JSON.stringify(nav.menu.mainNavigation)}]`;
const MENU_BUTTON = `header button[aria-label=${JSON.stringify(nav.menu.open)}]`;
const MENU_OPEN_SCRIPT = `Boolean(document.querySelector(${pageValue(MOBILE_NAV)}))`;

const pathIs = (path: string): string => `location.pathname === ${pageValue(path)}`;
const pathUnder = (path: string): string => `location.pathname.startsWith(${pageValue(path)})`;

/** The viewer's status entry resolves to the concrete report behind it. */
const VIEWER_REPORT =
  `location.pathname.startsWith("/reports/")` +
  ` && location.pathname !== "/reports/latest"` +
  ` && location.pathname !== "/reports/trends"`;

const weekSelected = (source: string): string => {
  const selector = `[data-overview-week-tab=${JSON.stringify(source)}]`;
  return `document.querySelector(${pageValue(selector)})?.getAttribute('aria-selected') === 'true'`;
};

const adminTabIs = (tab: string): string =>
  `location.pathname === ${pageValue(ADMIN_ROUTE)}` +
  ` && new URLSearchParams(location.search).get("tab") === ${pageValue(tab)}`;

/** One transition and how the destination proves it was reached. */
interface Step {
  readonly kind: "menu" | "saved" | "button" | "week" | "admin-tab";
  readonly to: string;
  readonly target: string;
  readonly verify: string;
}

/** One role's journey: its home label, its home address check and its steps. */
interface Journey {
  readonly role: Role;
  readonly start: string;
  readonly home: string;
  readonly steps: readonly Step[];
}

const menuStep = (to: string, href: string, verify: string): Step => ({
  kind: "menu",
  to,
  target: href,
  verify,
});

const buttonStep = (label: string): Step => ({
  kind: "button",
  to: label,
  target: label,
  verify: pressedIs(label),
});

const weekStep = (label: string, source: string): Step => ({
  kind: "week",
  to: label,
  target: source,
  verify: weekSelected(source),
});

const ADMIN_SECTION_TABS = [
  "groups",
  "products",
  "periods",
  "reminders",
  "reopen",
  "jobs",
  "actions",
  "ai",
  "settings",
] as const satisfies readonly (keyof typeof nav.adminTabs)[];

const TRENDS_STEPS: readonly Step[] = [
  buttonStep(headDashboard.trends.windowYear),
  buttonStep(headDashboard.trends.windowWeeks),
];

const REPORT_SCOPE_STEPS: readonly Step[] = [
  buttonStep(headReports.page.byLead),
  buttonStep(headReports.page.byProduct),
];

/** Leads reach Trends through a saved URL. Only History and Report are in their menu. */
const LEAD_JOURNEY: Journey = {
  role: "lead",
  start: nav.links.report,
  home: pathUnder("/reporter/report"),
  steps: [
    menuStep(nav.links.history, "/reports", pathIs("/reports")),
    menuStep(nav.links.report, "/reporter/report", pathUnder("/reporter/report")),
    weekStep(common.weekTabs.next, "next"),
    weekStep(common.weekTabs.current, "current"),
    {
      kind: "saved",
      to: nav.links.trends,
      target: "/reports/trends",
      verify: pathIs("/reports/trends"),
    },
    ...TRENDS_STEPS,
  ],
};

/** The Head walks the menu and the tabs of the report page and of Trends. */
const HEAD_JOURNEY: Journey = {
  role: "head",
  start: nav.links.dashboard,
  home: pathIs("/head/dashboard"),
  steps: [
    menuStep(nav.links.history, "/reports", pathIs("/reports")),
    menuStep(nav.links.status, "/head/report", pathUnder("/head/report/")),
    ...REPORT_SCOPE_STEPS,
    buttonStep(leadReview.review.verdict.modeReview),
    buttonStep(leadReview.review.verdict.modeRead),
    ...REPORT_SCOPE_STEPS,
    menuStep(nav.links.trends, "/reports/trends", pathIs("/reports/trends")),
    ...TRENDS_STEPS,
    menuStep(nav.links.dashboard, "/head/dashboard", pathIs("/head/dashboard")),
  ],
};

/** The Viewer walks the menu and the scope tabs of the open report. */
const VIEWER_JOURNEY: Journey = {
  role: "viewer",
  start: nav.links.status,
  home: VIEWER_REPORT,
  steps: [
    menuStep(nav.links.history, "/reports", pathIs("/reports")),
    menuStep(nav.links.status, "/reports/latest", VIEWER_REPORT),
    ...REPORT_SCOPE_STEPS,
    menuStep(nav.links.trends, "/reports/trends", pathIs("/reports/trends")),
    ...TRENDS_STEPS,
  ],
};

/** The Admin walks Trends and then every section; Admin pages carry the shared header. */
const ADMIN_JOURNEY: Journey = {
  role: "admin",
  start: nav.adminTabs.users,
  home: pathIs(ADMIN_ROUTE),
  steps: [
    menuStep(nav.links.trends, "/reports/trends", pathIs("/reports/trends")),
    ...TRENDS_STEPS,
    menuStep(nav.links.admin, ADMIN_ROUTE, pathIs(ADMIN_ROUTE)),
    ...ADMIN_SECTION_TABS.map((tab): Step => ({
      kind: "admin-tab",
      to: nav.adminTabs[tab],
      target: tab,
      verify: adminTabIs(tab),
    })),
  ],
};

const JOURNEYS: readonly Journey[] = [LEAD_JOURNEY, HEAD_JOURNEY, VIEWER_JOURNEY, ADMIN_JOURNEY];

const RUN_WIDTHS: readonly number[] = [WIDE_WIDTH, PHONE_WIDTH];

/** The tops a settled page reports at scrollY = 0; null when the part is absent. */
interface Snapshot {
  readonly headerTop: number | null;
  readonly headerHeight: number | null;
  readonly menuTop: number | null;
  readonly headingTop: number | null;
  readonly headingLeft: number | null;
  readonly blockTop: number | null;
}

const MEASURE_SCRIPT = `(() => {
  window.scrollTo(0, 0);
  const box = (el) => (el instanceof Element ? el.getBoundingClientRect() : null);
  const shown = (rect) => (rect !== null && rect.width > 0 && rect.height > 0 ? rect : null);
  const header = box(document.querySelector('[data-testid="nav-bar"]'));
  const desktopNav = box(document.querySelector(${pageValue(DESKTOP_NAV)}));
  const menuButton = box(document.querySelector(${pageValue(MENU_BUTTON)}));
  const menu = shown(desktopNav) ?? shown(menuButton);
  const picker = document.querySelector(${pageValue(ADMIN_TAB_PICKER)});
  const h1 = shown(box(picker)) && box(document.querySelector('h1'))?.height === 1 ? picker : document.querySelector('h1');
  const heading = box(h1);
  const main = document.querySelector('main') ?? document.body;
  let block = null;
  if (h1 !== null && heading !== null) {
    for (const el of main.querySelectorAll('*')) {
      if (el === h1 || h1.contains(el) || el.contains(h1)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 8 && rect.top >= heading.top - 1) {
        block = rect;
        break;
      }
    }
  }
  return {
    headerTop: header === null ? null : header.top,
    headerHeight: header === null ? null : header.height,
    menuTop: menu === null ? null : menu.top,
    headingTop: heading === null ? null : heading.top,
    headingLeft: heading === null ? null : heading.left,
    blockTop: block === null ? null : block.top,
  };
})()`;

/** The columns of layout.tsv: what each measure is called and where it reads it. */
interface Item {
  readonly label: string;
  readonly value: (snapshot: Snapshot) => number | null;
}

const ITEMS: readonly Item[] = [
  { label: "header-top", value: (s) => s.headerTop },
  { label: "header-height", value: (s) => s.headerHeight },
  { label: "menu-top", value: (s) => s.menuTop },
  { label: "heading-top", value: (s) => s.headingTop },
  { label: "heading-left", value: (s) => s.headingLeft },
  { label: "block-top", value: (s) => s.blockTop },
];

const HEADER_ROW = ["role", "width", "from", "to", "what", "was", "became", "difference"].join(
  "\t",
);

/** Where the run writes one role at one width. */
interface Run {
  readonly browser: ShotBrowser;
  readonly file: string;
  readonly width: number;
  readonly role: Role;
  readonly mobile: boolean;
}

/** One finished transition with the two snapshots around it. */
interface Move {
  readonly run: Run;
  readonly from: string;
  readonly to: string;
  readonly before: Snapshot;
  readonly after: Snapshot;
}

interface Counts {
  readonly transitions: number;
  readonly jumped: number;
}

const px = (value: number): string => value.toFixed(1);

const measure = (browser: ShotBrowser): Promise<Snapshot> =>
  evalIn<Snapshot>(browser, MEASURE_SCRIPT);

const isVisible = (browser: ShotBrowser, selector: string): Promise<boolean> =>
  evalIn<boolean>(
    browser,
    `(() => { const el = document.querySelector(${pageValue(selector)});` +
      ` if (el === null) return false; const rect = el.getBoundingClientRect();` +
      ` return rect.width > 0 && rect.height > 0; })()`,
  );

/** A top-menu click; on a phone through the sheet, on a wide screen on the strip. */
async function clickMenuLink(run: Run, href: string): Promise<void> {
  const link = `a[href="${href}"]`;
  if (run.mobile) {
    await run.browser.run(["click", MENU_BUTTON]);
    await waitFn(run.browser, MENU_OPEN_SCRIPT, "mobile menu");
    await run.browser.run(["click", `${MOBILE_NAV} ${link}`]);
    return;
  }
  await run.browser.run([
    "click",
    `nav[aria-label=${JSON.stringify(nav.menu.mainNavigation)}] ${link}`,
  ]);
}

/** A content toggle clicked by its visible name. */
async function clickNamedButton(run: Run, label: string): Promise<void> {
  await run.browser.run(["find", "role", "button", "click", "--name", label, "--exact"]);
}

/** An Admin section: the strip when wide, the compact picker on a phone. */
async function clickAdminTab(run: Run, tab: string): Promise<void> {
  const link = `a[href="${ADMIN_ROUTE}?tab=${tab}"]`;
  if (!run.mobile) {
    await run.browser.run(["click", `nav[aria-labelledby="admin-tabs-nav-label"] ${link}`]);
    return;
  }
  await run.browser.run(["click", ADMIN_TAB_PICKER]);
  const menuLink = `[role="menu"] ${link}`;
  await waitFn(
    run.browser,
    `Boolean(document.querySelector(${pageValue(menuLink)}))`,
    "admin section menu",
  );
  await run.browser.run(["click", menuLink]);
}

/** Check the real menu first, then exercise the saved address at both widths. */
async function openSavedTrends(run: Run, href: string): Promise<void> {
  const menu = run.mobile ? MOBILE_NAV : DESKTOP_NAV;
  if (run.mobile) {
    await run.browser.run(["click", MENU_BUTTON]);
    await waitFn(run.browser, MENU_OPEN_SCRIPT, "mobile menu");
  }
  const history = `${menu} a[href="/reports"]`;
  const trends = `${menu} a[href="${href}"]`;
  assert(await isVisible(run.browser, history), "Expected the lead's History link");
  assert.equal(
    await evalIn<boolean>(run.browser, `Boolean(document.querySelector(${pageValue(trends)}))`),
    false,
    "The lead menu must not offer Trends",
  );
  await run.browser.run(["open", shotUrl(E2E_BASE_URL, href)]);
}

/** The steps that apply at every width. */
async function clickControl(run: Run, step: Step): Promise<void> {
  if (step.kind === "saved") return openSavedTrends(run, step.target);
  if (step.kind === "menu") {
    await clickMenuLink(run, step.target);
    return;
  }
  if (step.kind === "button") {
    await clickNamedButton(run, step.target);
    return;
  }
  await clickAdminTab(run, step.target);
}

/** A week tab of the Reporter's overview; the grid shows no tabs when wide. */
async function clickWeekTab(run: Run, source: string): Promise<boolean> {
  const selector = `[data-overview-week-tab="${source}"]`;
  if (!(await isVisible(run.browser, selector))) return false;
  await run.browser.run(["click", selector]);
  return true;
}

/** Performs a transition. A week tab can be absent at this width. */
async function clickStep(run: Run, step: Step): Promise<boolean> {
  if (step.kind === "week") return clickWeekTab(run, step.target);
  await clickControl(run, step);
  return true;
}

const isPresent = <T>(value: T | null): value is T => value !== null;

/** One TSV row for one measure; null when either page lacks that part. */
function rowFor(move: Move, item: Item): Readonly<{ row: string; jumped: boolean }> | null {
  const was = item.value(move.before);
  const became = item.value(move.after);
  if (was === null || became === null) return null;
  const diff = became - was;
  const row = [
    move.run.role,
    String(move.run.width),
    move.from,
    move.to,
    item.label,
    px(was),
    px(became),
    px(diff),
  ].join("\t");
  return { row, jumped: Math.abs(diff) > JUMP_LIMIT_PX };
}

/** One transition's rows, appended as they are measured; did anything jump. */
async function recordMove(move: Move): Promise<boolean> {
  const entries = ITEMS.map((item) => rowFor(move, item)).filter(isPresent);
  const text = `${entries.map((entry) => entry.row).join("\n")}\n`;
  await appendFile(move.run.file, text, "utf8");
  return entries.some((entry) => entry.jumped);
}

async function checkDesktopFrame(run: Run, step: Step): Promise<void> {
  if (run.mobile || run.role !== "head" || step.kind !== "menu") return;
  if (step.target !== "/reports" && step.target !== "/head/report") return;
  const intact = await evalIn<boolean>(
    run.browser,
    `(() => {
      const box = document.querySelector('[data-testid="nav-bar"]')?.getBoundingClientRect();
      return window.scrollY === 0 && !!box && box.width > 0 && box.height > 0 &&
        box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth;
    })()`,
  );
  assert(intact, `Desktop navigation to ${step.target} moved or hid the header`);
}

/** One role at one width: open the home page, then walk the journey by clicks. */
async function runWidth(
  browser: ShotBrowser,
  journey: Journey,
  output: Readonly<{ file: string; width: number }>,
): Promise<Counts> {
  const run: Run = {
    browser,
    file: output.file,
    width: output.width,
    role: journey.role,
    mobile: output.width < DESKTOP_MENU_MIN_PX,
  };
  await browser.run(["set", "viewport", String(run.width), String(VIEWPORT_HEIGHT)]);
  await browser.run(["open", shotUrl(E2E_BASE_URL, ROLE_HOME_PATH[journey.role])]);
  await waitFn(browser, journey.home, `${journey.role} home at ${String(run.width)}`);
  await waitFn(browser, AFTER_READY, `${journey.role} home settled at ${String(run.width)}`);
  let from = journey.start;
  let before = await measure(browser);
  const jumps: boolean[] = [];
  for (const step of journey.steps) {
    if (await clickStep(run, step)) {
      await waitFn(browser, step.verify, `${from} -> ${step.to}`);
      await waitFn(browser, AFTER_READY, `${step.to} settled`);
      await checkDesktopFrame(run, step);
      const after = await measure(browser);
      jumps.push(await recordMove({ run, from, to: step.to, before, after }));
      from = step.to;
      before = after;
    }
  }
  return { transitions: jumps.length, jumped: jumps.filter(Boolean).length };
}

/** One role's session: sign in once, walk the journey at every width. */
async function runJourney(config: BrowserConfig, journey: Journey, file: string): Promise<Counts> {
  const browser = openSession(config, journey.role);
  try {
    await signIn(browser, journey.role);
    const counts: Counts[] = [];
    for (const width of RUN_WIDTHS) {
      counts.push(await runWidth(browser, journey, { file, width }));
    }
    return counts.reduce(
      (total, entry) => ({
        transitions: total.transitions + entry.transitions,
        jumped: total.jumped + entry.jumped,
      }),
      { transitions: 0, jumped: 0 },
    );
  } finally {
    await browser.close();
  }
}

void test(
  "the layout-stability run measures jumps on every menu and tab transition",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    await verifyInstalledAgentBrowser(AbortSignal.timeout(VERSION_TIMEOUT_MS));
    const directory = shotsDirectory(process.env[SHOTS_DIR_ENV]);
    await mkdir(directory, { recursive: true });
    const file = join(directory, "layout.tsv");
    await writeFile(file, `${HEADER_ROW}\n`, "utf8");
    const config = await createBrowserConfig();
    let totals: Counts = { transitions: 0, jumped: 0 };
    try {
      for (const journey of JOURNEYS) {
        const counts = await runJourney(config, journey, file);
        totals = {
          transitions: totals.transitions + counts.transitions,
          jumped: totals.jumped + counts.jumped,
        };
      }
    } finally {
      await disposeBrowserConfig(config.configDir);
    }
    assert(totals.transitions > 0, "the run measured no transition");
    console.log(
      `Total: ${String(totals.transitions)} transitions, more than ${String(JUMP_LIMIT_PX)} px apart: ${String(totals.jumped)}`,
    );
  },
);

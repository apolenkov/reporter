// Admin users tab: it must keep its header on one row, keep
// user rows short and visible, show a 34-letter product name whole, and stay
// clean at every capture width.
import type { ShotBrowser } from "./browser-runner.js";
import {
  auditA11y,
  horizontalOverflow,
  LONG_WORD,
  probeLongWord,
  rectsOf,
  visibleRows,
  wordBreaks,
} from "./criteria-measure.js";
import {
  evalIn,
  LABELS,
  openAt,
  pageSnapshot,
  refsWith,
  type Results,
  setTheme,
  shoot,
  waitRef,
  waitSnap,
} from "./criteria-support.js";
import { SHOT_THEMES, type ShotTheme } from "./screen-catalog.js";

const USERS_PATH = "/admin?tab=users";
const USERS_AREA = "admin-users";
const SMALL = 390;
const DESKTOP = 1280;
const FULL_HD = 1440;
const LARGE = 1920;
const TABLET = 768;
const PHONE = 320;
const HEADER_WIDTHS = [DESKTOP, FULL_HD, LARGE, SMALL] as const;
const AUDIT_WIDTHS = [PHONE, SMALL, TABLET, FULL_HD] as const;
const NAME_WIDTHS = [SMALL, FULL_HD] as const;
const ROW_LIMIT_PX = 56;
const ROW_MIN = 13;
const ROW_VISIBLE_MIN = 9;
const VIEWPORT_HEIGHT = 900;
const ROW_SELECTOR = "[data-testid=users-table] tbody tr";
const EMAIL_PAD = 3;

interface SameRow {
  readonly sameRow: boolean;
  readonly title: string;
  readonly button: string;
}

const SAME_ROW_SCRIPT = String.raw`((wanted) => {
  const heading = document.querySelector('main header h2');
  const title = heading && heading.getBoundingClientRect().height > 1
    ? heading : document.querySelector('main header [data-tab-count]');
  const button = Array.from(document.querySelectorAll('button')).find((element) =>
    ((element.getAttribute('aria-label') ?? '') + ' ' + (element.textContent ?? ''))
      .replace(/\s+/g, ' ').includes(wanted));
  if (!title || !button) return { sameRow: false, title: title ? 'found' : 'missing', button: button ? 'found' : 'missing' };
  const a = title.getBoundingClientRect();
  const b = button.getBoundingClientRect();
  return {
    sameRow: a.top < b.bottom && b.top < a.bottom,
    title: Math.round(a.top) + '..' + Math.round(a.bottom),
    button: Math.round(b.top) + '..' + Math.round(b.bottom),
  };
})`;

/** The section heading (the user count on phones) and Add share a visual row. */
function sameRow(browser: ShotBrowser, buttonText: string): Promise<SameRow> {
  return evalIn<SameRow>(browser, `${SAME_ROW_SCRIPT}(${JSON.stringify(buttonText)})`);
}

/** The users header keeps its identity and action together without sideways scroll. */
export async function checkHeaderRow(
  browser: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check(USERS_AREA, "header-layout", async () => {
    const widths: number[] = [];
    const failures: string[] = [];
    const shots: string[] = [];
    for (const width of HEADER_WIDTHS) {
      await openAt(browser, USERS_PATH, width);
      const overflow = await horizontalOverflow(browser);
      const row = await sameRow(browser, LABELS.adminUsers.add);
      shots.push(await shoot(browser, directory, `admin-users-header-${String(width)}`));
      widths.push(width);
      if (overflow !== null || !row.sameRow) {
        failures.push(`${String(width)}px: ${JSON.stringify({ overflow, ...row })}`);
      }
    }
    results.row({
      area: USERS_AREA,
      criterion: "header-layout",
      shots,
      measured: { widths, failures },
      pass: failures.length === 0,
    });
    return shots;
  });
}

async function fillUserField(browser: ShotBrowser, label: string, value: string): Promise<void> {
  await browser.run(["find", "label", label, "fill", value, "--exact"]);
}

async function pickOne(browser: ShotBrowser, ref: string): Promise<void> {
  await browser.run(["click", `@${ref}`]);
  const menu = await pageSnapshot(browser);
  const [option] = [...refsWith(menu, "option"), ...refsWith(menu, "menuitem")].slice(-1);
  if (option) await browser.run(["click", `@${option[0]}`]);
}

/** Picks the last option of every combobox the dialog opened, so saving can pass. */
async function pickComboboxes(browser: ShotBrowser): Promise<void> {
  const opened = await pageSnapshot(browser);
  for (const [ref, value] of Object.entries(opened.refs)) {
    if (value.role === "combobox") await pickOne(browser, ref);
  }
}

async function addUser(browser: ShotBrowser, index: number): Promise<void> {
  const email = `criteria-admin-${String(index).padStart(EMAIL_PAD, "0")}@weeklyreport.local`;
  await browser.run([
    "click",
    await waitRef(browser, "add-user", { role: "button", name: LABELS.adminUsers.add }),
  ]);
  await waitSnap(
    browser,
    "add-user dialog",
    (observed) => refsWith(observed, "dialog", LABELS.adminUsers.addTitle).length === 1,
  );
  await fillUserField(browser, LABELS.adminUsers.lastName, "Criteria");
  await fillUserField(browser, LABELS.adminUsers.firstName, `Test ${String(index)}`);
  await fillUserField(browser, LABELS.adminUsers.email, email);
  await pickComboboxes(browser);
  await browser.run([
    "click",
    await waitRef(browser, "user save", { role: "button", name: LABELS.adminUsers.save }),
  ]);
  await waitSnap(
    browser,
    "user dialog closed",
    (observed) => refsWith(observed, "dialog", LABELS.adminUsers.addTitle).length === 0,
  );
}

async function ensureUsers(browser: ShotBrowser): Promise<{ total: number; visible: number }> {
  let counts = await visibleRows(browser, ROW_SELECTOR, VIEWPORT_HEIGHT);
  for (let index = counts.total + 1; counts.total < ROW_MIN && index <= ROW_MIN; index += 1) {
    await addUser(browser, index);
    await browser.run(["reload"]);
    counts = await visibleRows(browser, ROW_SELECTOR, VIEWPORT_HEIGHT);
  }
  return counts;
}

/** at 1440×900 user rows are ≤56px tall and at least 9 of 13 are visible. */
export async function checkUserRows(
  browser: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check(USERS_AREA, "row-density", async () => {
    await openAt(browser, USERS_PATH, FULL_HD);
    const counts = await ensureUsers(browser);
    const geometry = await rectsOf(browser, ROW_SELECTOR);
    const tooTall = geometry.filter((row) => row.height > ROW_LIMIT_PX);
    const file = await shoot(browser, directory, "admin-users-row-density-1440");
    const measured = {
      total: counts.total,
      visible: counts.visible,
      maxRowHeightPx: Math.max(...geometry.map((row) => row.height), 0),
      rowsOverLimit: tooTall.length,
    };
    results.row({
      area: USERS_AREA,
      criterion: "row-density",
      shots: [file],
      measured,
      pass: counts.total >= ROW_MIN && counts.visible >= ROW_VISIBLE_MIN && tooTall.length === 0,
    });
    return [file];
  });
}

interface WidthAudit {
  readonly width: number;
  readonly violations: number;
  readonly shots: string[];
}

async function auditAtWidth(
  browser: ShotBrowser,
  directory: string,
  width: number,
): Promise<WidthAudit> {
  let violations = 0;
  const shots: string[] = [];
  for (const theme of SHOT_THEMES as readonly ShotTheme[]) {
    await setTheme(browser, theme);
    await openAt(browser, USERS_PATH, width);
    if (theme === "light") violations = (await auditA11y(browser)).violations;
    shots.push(
      await shoot(browser, directory, `admin-users-accessibility-${String(width)}-${theme}`),
    );
  }
  await setTheme(browser, "light");
  return { width, violations, shots };
}

/** shots at four widths in both themes and axe with no violations. */
export async function checkWidthsAndAxe(
  browser: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check(USERS_AREA, "accessibility", async () => {
    const audits: { width: number; violations: number }[] = [];
    const shots: string[] = [];
    for (const width of AUDIT_WIDTHS) {
      const seen = await auditAtWidth(browser, directory, width);
      shots.push(...seen.shots);
      audits.push({ width: seen.width, violations: seen.violations });
    }
    const failed = audits.filter((entry) => entry.violations > 0).map((entry) => entry.width);
    results.row({
      area: USERS_AREA,
      criterion: "accessibility",
      shots,
      measured: { audits, widthsWithViolations: failed },
      pass: failed.length === 0,
    });
    return shots;
  });
}

const LONG_PAGES: readonly { who: "admin" | "lead" | "head" | "viewer"; path: string }[] = [
  { who: "admin", path: "/admin?tab=products" },
  { who: "lead", path: "/reporter/report" },
  { who: "head", path: "/head/dashboard" },
  { who: "viewer", path: "/reports/latest" },
];

interface LongWidthSeen {
  readonly probe: Awaited<ReturnType<typeof probeLongWord>>;
  readonly broken: boolean;
  readonly shot: string;
}

/** One page and width: is the long word whole, and what does the probe say. */
async function longNameAtWidth(
  browser: ShotBrowser,
  job: { directory: string; page: string },
  width: number,
): Promise<LongWidthSeen> {
  await openAt(browser, job.page, width);
  const probe = await probeLongWord(browser, LONG_WORD);
  const entry = (await wordBreaks(browser, [LONG_WORD])).words[0];
  const broken = entry !== undefined && entry.present && entry.lines > 1;
  const shot = await shoot(
    browser,
    job.directory,
    `admin-users-product-name-${job.page}-${String(width)}`,
  );
  return { probe, broken, shot };
}

interface LongPageSeen {
  readonly perWidth: Record<string, unknown>;
  readonly shots: string[];
  readonly present: boolean;
  readonly whole: boolean;
}

async function longNameOnPage(
  browser: ShotBrowser,
  directory: string,
  page: string,
): Promise<LongPageSeen> {
  const perWidth: Record<string, unknown> = {};
  const shots: string[] = [];
  let present = true;
  let whole = true;
  for (const width of NAME_WIDTHS) {
    const seen = await longNameAtWidth(browser, { directory, page }, width);
    present = present && seen.probe.present;
    whole = whole && seen.probe.present && !seen.probe.clipped && !seen.broken;
    perWidth[`${String(width)}px`] = { ...seen.probe, broken: seen.broken };
    shots.push(seen.shot);
  }
  return { perWidth, shots, present, whole };
}

/** the 34-letter word shows whole at 390 and 1440 on the product's four pages. */
export async function checkLongName(
  sessions: Readonly<Record<"admin" | "lead" | "head" | "viewer", ShotBrowser>>,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check(USERS_AREA, "product-name", async () => {
    const shots: string[] = [];
    const report: Record<string, unknown> = {};
    let allPresent = true;
    let allWhole = true;
    for (const page of LONG_PAGES) {
      const seen = await longNameOnPage(sessions[page.who], directory, page.path);
      allPresent = allPresent && seen.present;
      allWhole = allWhole && seen.whole;
      report[page.who] = seen.perWidth;
      shots.push(...seen.shots);
    }
    results.row({
      area: USERS_AREA,
      criterion: "product-name",
      shots,
      measured: allPresent
        ? report
        : { ...report, reason: `the word "${LONG_WORD}" is missing on some of the four pages` },
      pass: allPresent && allWhole,
    });
    return shots;
  });
}

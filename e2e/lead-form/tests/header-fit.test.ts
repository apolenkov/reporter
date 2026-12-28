import assert from "node:assert/strict";
import test from "node:test";

import {
  type AppLocale,
  DEV_LOGIN_EMAIL_BY_ROLE,
  LOCALE_COOKIE,
  type Role,
} from "@weeklyreport/shared";

import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { command, findRole, openAsNewVisitor, waitText } from "../browser.js";
import { registerE2eHooks } from "../fixtures.js";
import { waitClosed, waitScope } from "../helpers.js";

registerE2eHooks();

const ROLES: readonly Role[] = ["lead", "head", "admin", "viewer"];
const LOCALES: readonly AppLocale[] = ["ru", "en"];
const WIDTHS = [320, 360, 390, 640, 768, 1024, 1280];
const LARGE_TEXT = [130, 160];
const PHONE_WIDTH = 360;
const PAGE_TEST_WIDTHS = [320, 390, 640, 768, 1024];
const HEADER_READY = "Boolean(document.querySelector('[data-testid=nav-identity]'))";

// Names what sticks out of the screen or covers its neighbor in the header.
const HEADER_PROBLEMS = `(() => {
  const problems = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) problems.push('page scrolls sideways: ' + root.scrollWidth);
  const header = document.querySelector('[data-testid=nav-bar]');
  if (!header?.classList.contains('app-header-quiet')) problems.push('missing quiet header');
  if (header?.querySelector('[data-testid=nav-accent], [data-testid=nav-logout], [data-testid=theme-switcher]')) problems.push('unexpected header control');
  if (!header?.querySelector('button[data-testid=nav-identity]')) problems.push('missing identity trigger');
  const controls = [...document.querySelectorAll('header a, header button')]
    .filter(element => element.getClientRects().length > 0 && element.checkVisibility())
    .map(element => ({ name: element.textContent.trim() || element.getAttribute('aria-label'), box: element.getBoundingClientRect() }));
  controls.forEach(({ name, box }, index) => {
    if (box.left < 0 || box.right > root.clientWidth + 1) problems.push(name + ' leaves the screen');
    for (const other of controls.slice(index + 1)) {
      const width = Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left);
      const height = Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top);
      if (width > 1 && height > 1) problems.push(name + ' covers ' + other.name);
    }
  });
  return problems.join('; ');
})()`;

const MENU_FITS = `(() => {
  const menu = document.querySelector('[role=dialog]');
  if (!menu) return false;
  const box = menu.getBoundingClientRect();
  return box.left >= 0 && box.right <= innerWidth + 1 && menu.scrollWidth <= menu.clientWidth;
})()`;

const FOCUS_IS_VISIBLE = `(() => {
  const element = document.activeElement;
  if (!element || !element.matches(':focus-visible')) return false;
  const style = getComputedStyle(element);
  return style.outlineStyle !== 'none' || style.boxShadow !== 'none';
})()`;

async function openHome(role: Role, locale: AppLocale): Promise<void> {
  await command(["cookies", "set", LOCALE_COOKIE, locale, "--url", E2E_BASE_URL]);
  const email = encodeURIComponent(DEV_LOGIN_EMAIL_BY_ROLE[role]);
  await openAsNewVisitor(`/auth/dev-login?role=${role}&email=${email}`);
  await command(["wait", "--fn", HEADER_READY]);
}

async function setTextSize(percent: number): Promise<void> {
  await command(["eval", `document.documentElement.style.fontSize = '${percent}%'; true`]);
}

async function expectHeaderFits(state: string): Promise<void> {
  const { result } = await command(["eval", HEADER_PROBLEMS]);
  assert.equal(result, "", state);
}

async function expectPageFitsAtWidths(locale: AppLocale, page: string): Promise<void> {
  for (const width of PAGE_TEST_WIDTHS) {
    await command(["set", "viewport", String(width), "900"]);
    await expectHeaderFits(`${locale}, ${page}, ${width}px`);
  }
}

for (const role of ROLES) {
  void test(`the header of the ${role} role fits every width in both languages`, async () => {
    for (const locale of LOCALES) {
      await openHome(role, locale);
      for (const width of WIDTHS) {
        await command(["set", "viewport", String(width), "900"]);
        await expectHeaderFits(`${locale}, ${width}px`);
      }
      await command(["set", "viewport", String(PHONE_WIDTH), "800"]);
      for (const percent of LARGE_TEXT) {
        await setTextSize(percent);
        await expectHeaderFits(`${locale}, ${PHONE_WIDTH}px, text ${percent}%`);
      }
    }
  });
}

const ADMIN_TABS = [
  "users",
  "groups",
  "products",
  "activities",
  "periods",
  "reminders",
  "reopen",
  "jobs",
  "actions",
  "ai",
  "settings",
];
const PAGES: Readonly<Record<Role, readonly string[]>> = {
  admin: [
    ...ADMIN_TABS.map((tab) => `/admin?tab=${tab}`),
    "/feedback",
    "/pdf-exports",
    "/reports/trends",
  ],
  head: ["/head/dashboard", "/head/report", "/reports", "/reports/trends", "/pdf-exports"],
  lead: ["/reporter/report", "/reports", "/reports/trends"],
  viewer: ["/reports/latest", "/reports", "/reports/trends"],
};
const PAGE_READY = `${HEADER_READY} && Boolean(document.querySelector('main')?.textContent.trim()) && !document.querySelector('main :is(.skeleton, .animate-pulse)')`;

for (const role of ROLES) {
  void test(`no page of the ${role} role scrolls sideways in either language`, async () => {
    for (const locale of LOCALES) {
      await openHome(role, locale);
      for (const page of PAGES[role]) {
        await openAsNewVisitor(page);
        await command(["wait", "--fn", PAGE_READY]);
        await expectPageFitsAtWidths(locale, page);
      }
    }
  });
}

void test("the filters of return requests wrap on the narrowest phone", async () => {
  await openHome("admin", "ru");
  await command(["set", "viewport", "320", "800"]);
  await openAsNewVisitor("/admin?tab=reopen");
  // The pending filter is active by default. All filters must fit when expanded.
  await waitScope({ role: "button", name: "Фильтры (1)" });
  await findRole("button", "Фильтры (1)", { action: "click" });
  await waitText("Отклонены");
  await expectHeaderFits("return requests, 320px");
});

void test("the phone menu opens and closes by keyboard and by touch with large text", async () => {
  await command(["set", "viewport", String(PHONE_WIDTH), "800"]);
  await openHome("lead", "en");
  await setTextSize(160);
  const menu = { role: "dialog", name: "Menu" };
  const trigger = 'button[aria-label="Open navigation menu"]';

  await command(["focus", trigger]);
  await command(["press", "Enter"]);
  await waitScope(menu);
  // The panel slides in, so its place is final only after the animation.
  await command(["wait", "--fn", MENU_FITS]);
  await command(["press", "Tab"]);
  await command(["wait", "--fn", FOCUS_IS_VISIBLE]);
  await command(["press", "Escape"]);
  await waitClosed(menu);
  await command(["wait", "--fn", `document.activeElement?.matches(${JSON.stringify(trigger)})`]);

  await command(["click", trigger]);
  await waitScope(menu);
  await findRole("button", "Close", { action: "click" });
  await waitClosed(menu);
});

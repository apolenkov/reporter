import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { LOCALE_COOKIE } from "@weeklyreport/shared";

import dashboard from "../../../apps/web/src/i18n/messages/ru/head-dashboard.json" with { type: "json" };
import review from "../../../apps/web/src/i18n/messages/ru/lead-records-review.json" with { type: "json" };
import nav from "../../../apps/web/src/i18n/messages/ru/nav.json" with { type: "json" };
import { command, openAsNewVisitor } from "../../lead-form/browser.js";
import { registerE2eHooks } from "../../lead-form/fixtures.js";
import { escapePattern } from "../../lead-form/overview/overview.fixtures.js";
import { RU } from "../../lead-form/tests/circle/ru-labels.js";
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { LABELS } from "../criteria-support.js";
import { SHOTS_DIR_ENV, shotsDirectory } from "../screen-catalog.js";
import { createDayRun, createTsv } from "./lead-day-support.js";
import { measureAction } from "./role-action.js";

registerE2eHooks();

const TIMEOUT = 55 * 60_000;
const WIDTHS = [1440, 360];
const HEIGHT = 900;
const starts = (label: string) => `^${escapePattern(label)}`;
const exact = (label: string) => `${starts(label)}$`;
const named = (label: string) => label.split("{name}").map(escapePattern).join(".+");
const submissions = dashboard.kpi.submissionsAria
  .split(/\{\w+\}/u)
  .map(escapePattern)
  .join(String.raw`\d+`);
const reviewSection = named(dashboard.queue.reviewSectionAria);
const save = [starts("Добавить"), exact(RU.save)].join("|");
const slides = ["slides", starts(LABELS.headReport.slides)] as const;
const history = ["history", starts(nav.links.history)] as const;
const trends = ["trends", starts(nav.links.trends)] as const;
const closeSlides = ["close-slides", exact(LABELS.headReport.report)] as const;
const reopen = ["reopen", "Открыть период заново"] as const;
const confirm = ["confirm-reopen", "Открыть период заново"] as const;
const journeys = {
  head: [
    ["dashboard", RU.roles.head],
    ["risks", [LABELS.blocked, LABELS.atRisk, "Блокер"].map(escapePattern).join("|")],
    ["all", `${starts("Все")}( |$)|${exact(dashboard.escalations.collapse)}`],
    ["pending", [escapePattern(dashboard.queue.showPending), submissions].join("|")],
    ["remind", starts(dashboard.alert.sendReminder)],
    ["clear-pending", "Показать всех"],
    ["review", reviewSection],
    ["return", "Вернуть на доработку"],
    ["reason", RU.reason, "Please clarify the schedule"],
    ["send-back", RU.sendBack],
    ["dashboard-return", exact(nav.links.dashboard)],
    ["next-section", reviewSection],
    ["approve", named(review.review.verdict.approveAria)],
    slides,
    closeSlides,
    ["publish", RU.publish],
    ["confirm-publication", RU.publishAnyway],
    reopen,
    confirm,
    history,
    trends,
  ],
  viewer: [
    ["latest", RU.roles.viewer],
    ["expand", "@button[data-product-accordion-toggle][aria-expanded=false]"],
    ["filter", starts(LABELS.headReport.filterAll)],
    ["submitted", starts(LABELS.headReport.filterSubmitted)],
    slides,
    closeSlides,
    history,
    ["previous", "@main a[href^='/reports/']"],
    ["download", "Выгрузить PDF"],
    ["back", "BrowserBack"],
    trends,
  ],
  admin: [
    ["sign-in", RU.roles.admin],
    [
      "requests",
      [starts(review.review.reopen.tabBadge), escapePattern(nav.adminTabs.reopen)].join("|"),
    ],
    ["periods", starts(nav.adminTabs.periods)],
    ["publish-current", "Опубликовать сейчас"],
    ["confirm-current", starts(RU.publish)],
    reopen,
    confirm,
    ["users", starts(nav.adminTabs.users)],
    ["add-user", "Добавить пользователя"],
    ["surname", "Фамилия", "Audit"],
    ["given-name", starts(LABELS.adminUsers.firstName), "Sample"],
    ["mail", "Почта", "sample@example.invalid"],
    ["user-role", "@select[name=role]", "viewer"],
    ["save-user", save],
    ["groups", starts(nav.adminTabs.groups)],
    ["add-group", "Добавить группу"],
    ["group-name", "Название", "Audit group"],
    ["save-group", save],
    ["products", starts(nav.adminTabs.products)],
    ["add-product", "Добавить продукт"],
    ["product-name", "Название продукта", "Audit product"],
    ["choose-lead", "@select[name=leadId]"],
    ["save-product", save],
    ["edit", "Изменить: Audit product"],
    ["rename", "Название продукта", "Audit revised"],
    ["save-edit", "Сохранить изменения"],
    ["actions", "Дополнительные действия: Audit revised"],
    ["archive", starts("Архивировать")],
    ["confirm-archive", exact("Архивировать")],
    ["calendar", starts(nav.adminTabs.periods)],
    ["add-period", "Добавить период"],
    // Move the focused month outside the seeded weeks using the native date control.
    ["start-month", "@[data-testid=periods-create-start]"],
    ["previous-month", "@[data-testid=periods-create-start]"],
    ["free-month", "@[data-testid=periods-create-start]"],
    ["save-period", "@[data-testid=periods-create-submit]"],
    ["reminders", starts(nav.adminTabs.reminders)],
    ["add-reminder", "Добавить напоминание"],
    ["save-reminder", "@[data-testid=policy-save-button]"],
    ["journal", [exact(nav.adminTabs.actions), "Журнал действий"].join("|")],
    ["search", "Поиск действий", "Audit"],
  ],
} as const;

type JourneyAction = readonly [string, string, string?, number?];
const adminTabs = new Set([
  "requests",
  "periods",
  "users",
  "groups",
  "products",
  "calendar",
  "reminders",
  "journal",
]);

function mobileSteps(item: JourneyAction): JourneyAction[] {
  const [key] = item;
  if (adminTabs.has(key))
    return [[`tabs-${key}`, "@button[aria-labelledby~=admin-tab-picker-value]"], item];
  if (key === "slides") return [["slides-menu", "Периоды и другие действия"], item];
  if (["history", "trends", "dashboard-return"].includes(key))
    return [[`menu-${key}`, exact(nav.menu.open)], item];
  return [item];
}

async function walk(role: keyof typeof journeys, width: number): Promise<string[]> {
  const directory = join(shotsDirectory(process.env[SHOTS_DIR_ENV]), role, String(width));
  await mkdir(directory, { recursive: true });
  const file = join(directory, "day.tsv");
  await createTsv(file);
  const run = createDayRun({ directory, file, width });
  await command(["set", "viewport", String(width), String(HEIGHT)]);
  await command(["cookies", "set", LOCALE_COOKIE, "ru", "--url", E2E_BASE_URL]);
  await openAsNewVisitor("/?stay=1");
  const failures: string[] = [];
  const steps = journeys[role].flatMap((item): JourneyAction[] =>
    width === WIDTHS[1] ? mobileSteps(item) : [item],
  );
  for (const [index, action] of steps.entries()) {
    const result = await measureAction(run, index + 1, action);
    failures.push(...(result ? [] : [[role, width, action[0]].join("/")]));
  }
  assert(run.rows > 0);
  return failures;
}

for (const role of ["head", "viewer", "admin"] as const) {
  for (const width of WIDTHS) {
    void test(`Russian ${role} day at ${String(width)}`, { timeout: TIMEOUT }, async () => {
      const failures = await walk(role, width);
      assert.deepEqual(failures, []);
    });
  }
}

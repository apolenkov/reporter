import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { LOCALE_COOKIE } from "@weeklyreport/shared";

import { command, openAsNewVisitor } from "../../lead-form/browser.js";
import { registerE2eHooks } from "../../lead-form/fixtures.js";
import { RU } from "../../lead-form/tests/circle/ru-labels.js";
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { SHOTS_DIR_ENV, shotsDirectory } from "../screen-catalog.js";
import { createDayRun, createTsv } from "./lead-day-support.js";
import { measureAction } from "./role-action.js";

registerE2eHooks();

const TIMEOUT = 55 * 60_000;
const WIDTHS = [1440, 360];
const HEIGHT = 900;
const slides = ["slides", "^Слайды"] as const;
const history = ["history", "^История"] as const;
const trends = ["trends", "^Динамика"] as const;
const reopen = ["reopen", "Открыть период заново"] as const;
const confirm = ["confirm-reopen", "Открыть период заново"] as const;
const journeys = {
  head: [
    ["dashboard", RU.roles.head],
    ["risks", "заблокировано|под риском|блокер"],
    ["all", "^Все( |$)|^Свернуть$"],
    ["pending", "не отправил|ожидают в моей группе"],
    ["remind", "^Напомнить"],
    ["clear-pending", "Показать всех"],
    ["review", "Проверить раздел отчёта"],
    ["return", "Вернуть на доработку"],
    ["reason", RU.reason, "Please clarify the schedule"],
    ["send-back", RU.sendBack],
    ["dashboard-return", "^Панель руководителя$"],
    ["next-section", "Проверить раздел отчёта"],
    ["approve", "Согласовать раздел"],
    slides,
    ["close-slides", "^Отчёт$"],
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
    ["filter", "^Все разделы"],
    ["submitted", "^Только отправленные разделы"],
    slides,
    ["close-slides", "^Отчёт$"],
    history,
    ["previous", "@main a[href^='/reports/']"],
    ["download", "Выгрузить PDF"],
    ["back", "BrowserBack"],
    trends,
  ],
  admin: [
    ["sign-in", RU.roles.admin],
    ["requests", "^Возврат|Запросы на возврат"],
    ["periods", "^Периоды"],
    ["publish-current", "Опубликовать сейчас"],
    ["confirm-current", "^Опубликовать"],
    reopen,
    confirm,
    ["users", "^Пользователи"],
    ["add-user", "Добавить пользователя"],
    ["surname", "Фамилия", "Audit"],
    ["given-name", "^Имя", "Sample"],
    ["mail", "Почта", "sample@example.invalid"],
    ["user-role", "@select[name=role]", "viewer"],
    ["save-user", "^Добавить|^Сохранить$"],
    ["groups", "^Группы"],
    ["add-group", "Добавить группу"],
    ["group-name", "Название", "Audit group"],
    ["save-group", "^Добавить|^Сохранить$"],
    ["products", "^Продукты"],
    ["add-product", "Добавить продукт"],
    ["product-name", "Название продукта", "Audit product"],
    ["choose-lead", "@select[name=leadId]"],
    ["save-product", "^Добавить|^Сохранить$"],
    ["edit", "Изменить: Audit product"],
    ["rename", "Название продукта", "Audit revised"],
    ["save-edit", "Сохранить изменения"],
    ["actions", "Дополнительные действия: Audit revised"],
    ["archive", "^Архивировать"],
    ["confirm-archive", "^Архивировать$"],
    ["calendar", "^Периоды"],
    ["add-period", "Добавить период"],
    // Move the focused month outside the seeded weeks using the native date control.
    ["start-month", "@[data-testid=periods-create-start]"],
    ["previous-month", "@[data-testid=periods-create-start]"],
    ["free-month", "@[data-testid=periods-create-start]"],
    ["save-period", "@[data-testid=periods-create-submit]"],
    ["reminders", "^Напоминания"],
    ["add-reminder", "Добавить напоминание"],
    ["save-reminder", "@[data-testid=policy-save-button]"],
    ["journal", "^Действия$|Журнал действий"],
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
    return [[`menu-${key}`, "^Открыть меню$"], item];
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

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { LOCALE_COOKIE } from "@weeklyreport/shared";

import {
  beginTestSessions,
  closeOwnedSessions,
  command,
  disposeSessions,
  initializeSessions,
  openAsNewVisitor,
} from "../../lead-form/browser.js";
import { RU } from "../../lead-form/tests/circle/ru-labels.js";
import { verifyInstalledAgentBrowser } from "../../setup/environment/agent-browser-version.js";
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { prepareE2eData } from "../../setup/lane/reset.js";
import { SHOTS_DIR_ENV, shotsDirectory } from "../screen-catalog.js";
import { createDayRun, createTsv } from "./lead-day-support.js";
import { measureAction } from "./role-action.js";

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
    ["dashboard-return", "Панель руководителя|^Панель$"],
    ["details", "Подробнее|Подробности|Действия для"],
    ["return", "Вернуть на доработку"],
    ["reason", RU.reason, "Please clarify the schedule"],
    ["send-back", RU.sendBack],
    ["approve", "Согласовать раздел"],
    slides,
    ["close-slides", "Escape"],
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
    ["filter", "^Риски|^Заблокировано|^Под риском"],
    slides,
    ["download", "Скачать PDF"],
    ["close-slides", "Escape"],
    history,
    ["previous", "@main a[href^='/reports/']", "", 1],
    ["back", "Назад"],
    trends,
  ],
  admin: [
    ["sign-in", RU.roles.admin],
    ["requests", "Запросы на возврат"],
    ["periods", "^Периоды"],
    reopen,
    confirm,
    ["users", "^Пользователи"],
    ["add-user", "Добавить пользователя"],
    ["surname", "Фамилия", "Audit"],
    ["given-name", "^Имя", "Sample"],
    ["mail", "Почта", "sample@example.invalid"],
    ["save-user", "^Добавить$|^Сохранить$"],
    ["groups", "^Группы"],
    ["add-group", "Добавить группу"],
    ["group-name", "Название", "Audit group"],
    ["save-group", "^Добавить$|^Сохранить$"],
    ["products", "^Продукты"],
    ["add-product", "Добавить продукт"],
    ["product-name", "Название продукта", "Audit product"],
    ["lead", "^Лид$"],
    ["choose-lead", "@[role=option]"],
    ["save-product", "^Добавить$|^Сохранить$"],
    ["edit", "Изменить: Audit product"],
    ["rename", "Название продукта", "Audit revised"],
    ["save-edit", "Сохранить изменения"],
    ["archive", "Архивировать.*Audit revised"],
    ["confirm-archive", "^Архивировать$"],
    ["calendar", "^Периоды"],
    ["add-period", "Добавить период"],
    ["start", "@input[type=date]", "2035-01-01"],
    ["save-period", "^Создать|^Добавить$"],
    ["reminders", "^Напоминания"],
    ["remind", "Отправить|Запустить"],
    ["journal", "Журнал действий"],
    ["search", "Поиск действий", "Audit"],
  ],
} as const;

async function walk(
  role: keyof typeof journeys,
  width: number,
  signal: AbortSignal,
): Promise<string[]> {
  const directory = join(shotsDirectory(process.env[SHOTS_DIR_ENV]), role, String(width));
  await mkdir(directory, { recursive: true });
  const file = join(directory, "day.tsv");
  await createTsv(file);
  const run = createDayRun({ directory, file, width });
  beginTestSessions(signal);
  try {
    await prepareE2eData("demo", signal);
    await command(["set", "viewport", String(width), String(HEIGHT)]);
    await command(["cookies", "set", LOCALE_COOKIE, "ru", "--url", E2E_BASE_URL]);
    await openAsNewVisitor("/?stay=1");
    const failures: string[] = [];
    for (const [index, action] of journeys[role].entries()) {
      const result = await measureAction(run, index + 1, action);
      failures.push(...(result ? [] : [[role, width, action[0]].join("/")]));
    }
    assert(run.rows > 0);
    return failures;
  } finally {
    await closeOwnedSessions();
  }
}

void test(
  "other roles day in Russian at desktop and phone widths",
  { timeout: TIMEOUT },
  async () => {
    const signal = AbortSignal.timeout(TIMEOUT);
    await verifyInstalledAgentBrowser(signal);
    await initializeSessions(signal);
    const failures: string[] = [];
    try {
      const cases = (["head", "viewer", "admin"] as const).flatMap((role) =>
        WIDTHS.map((width) => ({ role, width })),
      );
      for (const { role, width } of cases) {
        failures.push(...(await walk(role, width, signal)));
      }
    } finally {
      await disposeSessions();
    }
    assert.deepEqual(failures, []);
  },
);

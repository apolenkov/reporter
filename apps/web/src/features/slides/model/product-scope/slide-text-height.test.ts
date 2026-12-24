import { describe, expect, it } from "vitest";

import { textLines } from "./slide-text-height";

// Text width of a risk card, a direction line, a current row and a dotted row
// on the approved picture, then how many lines the text takes there.
const RISK = 421;
const LINE = 419;
const CURRENT = 428;
const DOTTED = 405;
const NARROW_CURRENT = 418;
const WIDE_CURRENT = 412;
const WIDE_DOTTED = 427;

const PICTURE: readonly (readonly [number, number, string])[] = [
  [RISK, 2, "Нет согласованной модели данных — аналитика блокирует разработку"],
  [RISK, 2, "Влияние: задержка старта Dev-фазы на 2 недели"],
  [RISK, 2, "Внешний API контрагента нестабилен на пике трафика"],
  [RISK, 2, "Требования к аналитическому модулю не финализированы до старта разработки"],
  [RISK, 1, "Влияние: задержка Design-спринта на 1 неделю"],
  [RISK, 2, "Figma-прототип не согласован с PM — риск переработки верстки"],
  [RISK, 2, "Влияние: переработка компонентов на этапе Dev"],
  [LINE, 3, "Исследование новых интеграций заблокировано: партнёр задерживает доступ к API"],
  [
    CURRENT,
    2,
    "P1\u00A0\u00A0 PM: согласование требований к модулю портальной аналитики · Сиренев Б.",
  ],
  [CURRENT, 2, "P1\u00A0\u00A0 Анализ пользовательских сценариев для нового дашборда · Липов В."],
  [
    CURRENT,
    2,
    "P1\u00A0\u00A0 Разработка UI-kit для нового портала — компоненты форм и таблиц · Малиновая Г.",
  ],
  [
    CURRENT,
    2,
    "P1\u00A0\u00A0 Завершил рефакторинг модуля авторизации в Маркетинговом портале · Ильин В.П.",
  ],
  [CURRENT, 2, "P2\u00A0\u00A0 Провела интервью с 8 пользователями по болям чекаута · Сиренев Б."],
  [
    CURRENT,
    2,
    "P2\u00A0\u00A0 Согласовала требования к дашборду с 3 аналитическими командами · Липов В.",
  ],
  [
    CURRENT,
    2,
    "P2\u00A0\u00A0 Провела анализ инцидентов Q2 и подготовила action plan · Малиновая Г.",
  ],
  [CURRENT, 2, "Сопроводили 3 релиза смежных команд без простоя прод-среды · Фиалков Р.А."],
  [DOTTED, 2, "Стартовать дискавери-сессию с командой дизайна · Сиренев Б."],
  [DOTTED, 2, "Согласовать схему данных с бэкенд-командой · Липов В."],
  [DOTTED, 2, "Провести usability-тест с 5 пользователями по прототипу · Малиновая Г."],
  [DOTTED, 2, "Запланировал ревью архитектуры с платформенной командой · Ильин В.П."],
  [DOTTED, 2, "Утвердить структуру аналитического API до начала разработки · Сиренев Б."],
  [DOTTED, 2, "Использовать GraphQL вместо REST для аналитического слоя · Липов В."],
  [DOTTED, 2, "Принять Material Design 3 как базовую дизайн-систему портала · Малиновая Г."],
  [DOTTED, 2, "Переезд на новый IdP до конца месяца · Ильин В.П."],
  [DOTTED, 2, "Согласовать наём двух middle-разработчиков на Q3 · Ильин В.П."],
  [DOTTED, 2, "Ввести общий чек-лист готовности релиза для смежных команд · Фиалков Р.А."],
  [RISK, 2, "Провайдер платежей не выдал боевые ключи API"],
  [
    NARROW_CURRENT,
    2,
    "P1\u00A0\u00A0 Подключил повторную отправку вебхуков с паузами · Ильин В.П.",
  ],
  [NARROW_CURRENT, 2, "P1\u00A0\u00A0 Согласовала формат сверки платежей с финансами · Сиренев Б."],
  [NARROW_CURRENT, 2, "P2\u00A0\u00A0 Нагрузочный тест очереди сообщений · Фиалков Р.А."],
  [WIDE_CURRENT, 2, "Обновил инструкцию дежурного по сбоям обмена · Фиалков Р.А."],
  [WIDE_CURRENT, 2, "Спроектировала экран настроек интеграции · Малиновая Г."],
  [WIDE_CURRENT, 2, "Покрыл контрактными тестами модуль сверки · Ильин В.П."],
  [WIDE_DOTTED, 2, "Подключить боевой контур провайдера платежей · Сиренев Б."],
  [WIDE_DOTTED, 2, "Выпустить экран настроек интеграции · Малиновая Г."],
  [WIDE_DOTTED, 1, "Обновить сертификат шлюза · Ильин В.П."],
  [WIDE_DOTTED, 1, "Хранить журнал обмена 90 дней · Липов В."],
  [WIDE_DOTTED, 2, "Назначить второго разработчика на модуль сверки · Фиалков Р.А."],
];

// The name never breaks inside, as the slide draws it.
const withBoundName = (text: string): string =>
  text.replace(/· .+$/u, (name) => name.replaceAll(" ", "\u00A0"));

describe("textLines", () => {
  it.each(PICTURE)("at %i px gives the picture's %i lines, or one more", (width, lines, text) => {
    const estimate = textLines(withBoundName(text), width);

    expect(estimate).toBeGreaterThanOrEqual(lines);
    expect(estimate).toBeLessThanOrEqual(lines + 1);
  });

  it("breaks a word that is wider than the line", () => {
    expect(textLines("а".repeat(100), 180)).toBe(6);
  });

  it("starts a new line at every line break of the text", () => {
    expect(textLines("раз\nдва\n\nтри", 400)).toBe(4);
  });

  it("gives an empty text one line", () => {
    expect(textLines("", 400)).toBe(1);
  });
});

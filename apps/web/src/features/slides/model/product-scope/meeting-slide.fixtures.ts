import type { ReportSectionReadModel } from "@weeklyreport/shared";

import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import { buildProductScopedSlides } from "../product-scoped-slides";
import { type MeetingProduct, meetingProducts } from "./meeting-slide-products";

// The demo records of the approved slide picture.
export const AUTHORS = {
  sirenev: "Сиренев Борис",
  lipov: "Липов Виктор",
  malinovaya: "Малиновая Галина",
  ilyin: "Ильин Василий Петрович",
  fialkov: "Фиалков Роман Артурович",
} as const;

export type AuthorKey = keyof typeof AUTHORS;

export interface RecordSet {
  readonly blockers?: readonly (readonly [AuthorKey, string, string])[];
  readonly risks?: readonly (readonly [AuthorKey, string, string])[];
  // A rank of zero means the record has none.
  readonly current?: readonly (readonly [AuthorKey, number, string])[];
  readonly next?: readonly (readonly [AuthorKey, string])[];
  readonly decisions?: readonly (readonly [AuthorKey, string])[];
}

function authorSection(author: AuthorKey, set: RecordSet): ReportSectionFixture {
  const mine = <Row extends readonly [AuthorKey, ...unknown[]]>(rows: readonly Row[] = []) =>
    rows.filter(([key]) => key === author);
  const item = (type: "current" | "next", text: string, priorityRank: number) => ({
    type,
    text,
    tag: "",
    workflowStatus: "in_progress" as const,
    carriedOver: false,
    projectId: "p1",
    ...(priorityRank === 0 ? {} : { priorityRank }),
  });
  const risk =
    (severity: "blocked" | "at-risk") =>
    ([, text, impact]: readonly [AuthorKey, string, string]) => ({
      risk: text,
      impact,
      mitigation: "",
      severity,
      projectId: "p1",
    });
  return {
    reportSectionId: `section-${author}`,
    authorId: author,
    authorName: AUTHORS[author],
    projects: [{ projectId: "p1", projectName: "Маркетинговый портал", trafficLight: null }],
    items: [
      ...mine(set.current).map(([, rank, text]) => item("current", text, rank)),
      ...mine(set.next).map(([, text]) => item("next", text, 0)),
    ],
    risks: [...mine(set.blockers).map(risk("blocked")), ...mine(set.risks).map(risk("at-risk"))],
    decisions: mine(set.decisions).map(([, text]) => ({
      text,
      owner: "",
      impact: "",
      productId: "p1",
    })),
  };
}

export function sectionsOf(set: RecordSet): readonly ReportSectionReadModel[] {
  return Object.keys(AUTHORS).map((author) =>
    makeReportSectionFixture(authorSection(author as AuthorKey, set)),
  );
}

export function productsOf(set: RecordSet): readonly MeetingProduct[] {
  return buildProductScopedSlides(sectionsOf(set), "ru").flatMap((slide) =>
    meetingProducts(slide, "product", "ru"),
  );
}

export const PORTAL: RecordSet = {
  blockers: [
    [
      "lipov",
      "Нет согласованной модели данных — аналитика блокирует разработку",
      "задержка старта Dev-фазы на 2 недели",
    ],
    ["ilyin", "Внешний API контрагента нестабилен на пике трафика", ""],
  ],
  risks: [
    [
      "sirenev",
      "Требования к аналитическому модулю не финализированы до старта разработки",
      "задержка Design-спринта на 1 неделю",
    ],
    [
      "malinovaya",
      "Figma-прототип не согласован с PM — риск переработки верстки",
      "переработка компонентов на этапе Dev",
    ],
  ],
  current: [
    ["sirenev", 1, "PM: согласование требований к модулю портальной аналитики"],
    ["lipov", 1, "Анализ пользовательских сценариев для нового дашборда"],
    ["malinovaya", 1, "Разработка UI-kit для нового портала — компоненты форм и таблиц"],
    ["ilyin", 1, "Завершил рефакторинг модуля авторизации в Маркетинговом портале"],
    ["sirenev", 2, "Провела интервью с 8 пользователями по болям чекаута"],
    ["lipov", 2, "Согласовала требования к дашборду с 3 аналитическими командами"],
    ["malinovaya", 2, "Провела анализ инцидентов Q2 и подготовила action plan"],
    ["fialkov", 0, "Сопроводили 3 релиза смежных команд без простоя прод-среды"],
  ],
  next: [
    ["sirenev", "Стартовать дискавери-сессию с командой дизайна"],
    ["lipov", "Согласовать схему данных с бэкенд-командой"],
    ["malinovaya", "Провести usability-тест с 5 пользователями по прототипу"],
    ["ilyin", "Запланировал ревью архитектуры с платформенной командой"],
  ],
  decisions: [
    ["sirenev", "Утвердить структуру аналитического API до начала разработки"],
    ["lipov", "Использовать GraphQL вместо REST для аналитического слоя"],
    ["malinovaya", "Принять Material Design 3 как базовую дизайн-систему портала"],
    ["ilyin", "Переезд на новый IdP до конца месяца"],
    ["ilyin", "Согласовать наём двух middle-разработчиков на Q3"],
    ["fialkov", "Ввести общий чек-лист готовности релиза для смежных команд"],
  ],
};

export const PORTAL_DIRECTION = {
  id: "research",
  name: "Исследование новых интеграций",
  status: "red",
  note: "партнёр задерживает доступ к API",
  tail: "заблокировано: партнёр задерживает доступ к API",
} as const;

/** The first product of the picture, with its blocked direction. */
export function portalProduct(): MeetingProduct {
  const [product] = productsOf(PORTAL);
  if (!product) throw new Error("expected the portal product");
  return { ...product, directions: [PORTAL_DIRECTION], lines: [PORTAL_DIRECTION] };
}

export const PLATFORM: RecordSet = {
  blockers: [
    ["sirenev", "Провайдер платежей не выдал боевые ключи API", "сдвиг запуска на 2 недели"],
    ["ilyin", "Нет тестового контура у смежной команды", "интеграционные тесты стоят"],
    ["lipov", "Схема обмена не согласована с бухгалтерией", "выгрузка в учёт не стартует"],
  ],
  risks: [
    ["ilyin", "Лимит запросов партнёра мал для пика продаж", "отказы на чекауте в часы пик"],
    ["sirenev", "Сертификат шлюза истекает 15 января", "остановка обмена с партнёром"],
    ["malinovaya", "Один разработчик знает модуль сверки", "задержка исправлений при отпуске"],
    ["fialkov", "Очередь вебхуков растёт при сбоях партнёра", "задержка статусов заказов"],
    ["lipov", "Документация API партнёра устарела", "переделка части адаптера"],
  ],
  current: [
    ["ilyin", 1, "Подключил повторную отправку вебхуков с паузами"],
    ["sirenev", 1, "Согласовала формат сверки платежей с финансами"],
    ["ilyin", 1, "Разработка адаптера нового провайдера доставки"],
    ["lipov", 1, "Анализ расхождений в схеме платёжных статусов"],
    ["malinovaya", 2, "Подготовила макеты страницы ошибок оплаты"],
    ["fialkov", 2, "Нагрузочный тест очереди сообщений"],
    ["lipov", 2, "Описала контракт обмена с учётной системой"],
    ["ilyin", 2, "Перевела журнал обмена на единый формат"],
    ["fialkov", 0, "Обновил инструкцию дежурного по сбоям обмена"],
    ["sirenev", 0, "Интервью с поддержкой о частых жалобах на оплату"],
    ["malinovaya", 0, "Спроектировала экран настроек интеграции"],
    ["fialkov", 0, "Настроил оповещения о росте очереди"],
    ["lipov", 0, "Разобрала 12 обращений по возвратам платежей"],
    ["ilyin", 0, "Покрыл контрактными тестами модуль сверки"],
    ["sirenev", 0, "План перехода на новую версию API партнёра"],
  ],
  next: [
    ["sirenev", "Подключить боевой контур провайдера платежей"],
    ["lipov", "Провести совместный тест с бухгалтерией"],
    ["malinovaya", "Выпустить экран настроек интеграции"],
    ["ilyin", "Обновить сертификат шлюза"],
    ["fialkov", "Повторить нагрузочный тест после доработок"],
  ],
  decisions: [
    ["sirenev", "Выбрать резервного провайдера платежей"],
    ["ilyin", "Перейти на асинхронную сверку раз в час"],
    ["lipov", "Хранить журнал обмена 90 дней"],
    ["fialkov", "Назначить второго разработчика на модуль сверки"],
  ],
};

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.ru.svg">
  <img src="assets/readme/hero.ru.svg" alt="WeeklyReport: еженедельный статус-отчет отдела. Лиды заполняют секции, глава сводит их в один документ недели" width="100%">
</picture>

# WeeklyReport

**Русский** | [English](README.md)

[![Лицензия MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
![Node.js 26](https://img.shields.io/badge/node-26-339933)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6)

В WeeklyReport лиды ведут секции еженедельного отчета. Они отмечают статус
проектов, планы, риски и решения. Руководитель проверяет секции, публикует
общий отчет и выгружает его в PDF.

![Еженедельный отчет в WeeklyReport: лид добавляет статус, руководитель проверяет и публикует общий отчет, статус попадает в PDF](https://github.com/apolenkov/reporter/releases/download/readme-media/demo-20261208-3.gif)

Запись сделана на тестовых данных (`pnpm db:bootstrap:local demo`). Файл
лежит в [релизе readme-media](https://github.com/apolenkov/reporter/releases/tag/readme-media).

Быстрый ввод с озвучкой (синтезированный голос, 70 секунд):
[quick-entry-ru.mp4](https://github.com/apolenkov/reporter/releases/download/quick-entry-video/quick-entry-ru.mp4).

![Браузер обращается к Next.js, запросы tRPC идут в NestJS, API работает с PostgreSQL, очередями Redis, PDF-сервисом и SMTP](docs/images/architecture.ru.png)

Схема по исходникам приложений. Команда отрисовки
`rsvg-convert docs/images/architecture.ru.svg -o docs/images/architecture.ru.png`.

## Быстрый старт

Установите Git, клонируйте репозиторий и перейдите в его каталог.

```bash
git clone https://github.com/apolenkov/reporter.git
cd reporter
```

Нужны Node.js 26 (`.nvmrc`), pnpm из поля `packageManager` и OrbStack с
Kubernetes. Текущий контекст `kubectl` должен быть `orbstack`.

```bash
kubectl config use-context orbstack
kubectl config current-context # должен вывести orbstack
pnpm install
cp .env.example .env
pnpm deps:up
PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \
  pnpm db:bootstrap:local demo
pnpm dev
```

`pnpm deps:up` применяет [deploy/local-dev/deps.yaml](deploy/local-dev/deps.yaml) в
пространстве имен `wr-dev`: PostgreSQL, Redis, Mailpit и Gotenberg, все на localhost.
`pnpm deps:down` удаляет их и сохраняет тома с данными.

Откройте [localhost:3000](http://localhost:3000). В [руководстве по запуску](docs/quick-start.md)
описаны вход без SSO и проверка одноразовой базы.

## Report Assistant и ИИ-провайдеры

Лиды задают вопросы ассистенту по кнопке **Chat** в своем отчете. Пока
администратор не настроил ИИ-провайдера, ассистент недоступен.

1. Задайте серверные переменные из [.env.example](.env.example).
   `AI_PROVIDER_CONFIG_ENCRYPTION_KEY` шифрует сохраненные ключи провайдеров: это
   32 случайных байта, например из `openssl rand -base64 32`. Не меняйте его и
   `AI_PROVIDER_CONFIG_KEY_VERSION`, пока ключи сохранены
   ([эксплуатация](docs/operations.md)).
2. Перечислите разрешенные адреса (origin) в `AI_PROVIDER_ALLOWED_ORIGINS`.
   Ставьте `REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED=true`, только когда данные
   отчетов разрешено передавать провайдеру; при `false` ассистент выключен.
   Остальные переменные `REPORT_ASSISTANT_*` ограничивают поиск и вызовы
   провайдера.
3. В админке откройте `/admin?tab=ai`: выберите Mistral, OpenRouter, OpenAI,
   Groq, Jina или свой OpenAI-совместимый адрес, укажите модели и API-ключ,
   выполните проверку и активируйте. Эмбеддинги идут через то же подключение или
   через отдельное.

Для локальной разработки `db:seed:profile` может завести включенного провайдера
из переменных `E2E_AI_PROVIDER_*`, описанных в `.env.example`. Настоящие ключи в
репозиторий не коммитьте.

## Как устроено

Монорепозиторий на pnpm и Turborepo. Next.js с React обслуживает интерфейс и
проксирует запросы `/trpc` в NestJS. API хранит данные в PostgreSQL через
Prisma. BullMQ использует Redis для очередей. Gotenberg рендерит PDF,
Nodemailer отправляет уведомления через SMTP.

| Каталог                                                     | Что в нем                                      |
| ----------------------------------------------------------- | ---------------------------------------------- |
| [apps/web](apps/web/)                                       | Интерфейс Next.js и клиент tRPC                |
| [apps/api](apps/api/)                                       | NestJS, сервер tRPC, фоновые задачи и адаптеры |
| [packages/shared](packages/shared/)                         | Общие схемы Zod, типы и контракты              |
| [packages/ui](packages/ui/)                                 | Компоненты интерфейса и токены дизайна         |
| [packages/report-persistence](packages/report-persistence/) | Маппинг Prisma и снимки опубликованных отчетов |
| [packages/migrator-runtime](packages/migrator-runtime/)     | Зависимости Prisma CLI для образа миграций     |
| [prisma](prisma/)                                           | Схема, миграции и профили тестовых данных      |

## Жизненный цикл отчета

Состояние периода хранит одно каноническое поле `periodState`. Его пишут
вместе с `status`, `periodStatus`, `archived`, служебными флагами и
временными метками. Допустимы только шесть сочетаний этих полей. Их проверяют
ограничение CHECK в базе, общая схема и единый построитель переходов. Решение
записано в [ADR 0028](docs/adr/0028-report-lifecycle-is-one-governed-field-set.md).

![Состояния периода scheduled, open, published и archived, переходы между ними и шесть допустимых сочетаний полей жизненного цикла](docs/images/period-lifecycle.ru.svg)

PNG-файл: [period-lifecycle.ru.png](https://github.com/apolenkov/reporter/releases/download/task-1338-media/period-lifecycle.ru.png).

Схема по `prisma/models/report.prisma` и
`apps/api/src/modules/period/domain/period-transition.ts`. Команда отрисовки
`rsvg-convert docs/images/period-lifecycle.ru.svg -o /tmp/period-lifecycle.ru.png`.

## Качество

Проверки идут на рабочей машине. Перед каждой отправкой `pnpm check:push`
проверяет адреса авторов новых коммитов, ищет в них секреты и проверяет формат
и линтерами изменённые файлы. [Полный прогон](docs/operations.md#full-run-before-a-merge)
идёт один раз на волну перед слиянием и рассчитан на 10 минут. Покрытие, все
браузерные сценарии, PDF, образы и скорость проверяют
[перед выпуском](docs/operations.md#full-run-before-a-release)
([ADR 0032](docs/adr/0032-each-check-runs-in-one-place.md)).
[CI](.github/workflows/ci.yml) — запасной путь, запускается только
вручную. Локальные хуки описаны в [lefthook.yml](lefthook.yml).

| Проверка                                                           | Команда                                              | Где запускается                                                                                                         |
| ------------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Быстрый набор для отправки ветки                                   | `pnpm check:push`                                    | Lefthook pre-push; весь набор только без сравнения с `origin/main`                                                      |
| Полный локальный набор                                             | `pnpm check:full`                                    | Рабочая машина, один раз на волну перед слиянием                                                                        |
| Формат Prettier                                                    | `pnpm format:check`                                  | `check:full`; изменённые файлы в `check:push`; pre-commit для подготовленных файлов                                     |
| ESLint и Stylelint, 0 предупреждений                               | `pnpm lint:eslint`, `pnpm lint:stylelint`            | `check:full`; изменённые файлы в `check:push`; pre-commit для подготовленных файлов                                     |
| Согласованность Node.js и чистота дерева Git                       | `pnpm lint:runtime-node`, `pnpm lint:cleanliness`    | `check:full`                                                                                                            |
| Knip, неиспользуемые экспорты, типы, файлы и зависимости           | `pnpm unused`                                        | `check:full`                                                                                                            |
| Строгая проверка типов                                             | `pnpm typecheck`                                     | `check:full`                                                                                                            |
| Тесты пакетов, Prisma и репозиторных скриптов                      | `pnpm test`                                          | `check:full`                                                                                                            |
| Покрытие Vitest для API и Web                                      | `pnpm test:coverage`                                 | Перед выпуском; CI `coverage` запасной                                                                                  |
| Валидация требований OpenSpec                                      | `pnpm spec:check`                                    | `check:full`                                                                                                            |
| Снимок и достижимая история Git, Gitleaks с маскированием значений | `pnpm scan:secrets`                                  | `check:full`; новые коммиты в `check:push`                                                                              |
| Аудит зависимостей                                                 | `pnpm audit:dependencies`                            | `check:full`                                                                                                            |
| Браузерные сценарии по одному; в CI четыре шарда                   | `pnpm test:e2e`                                      | Изменённые экраны перед слиянием, все перед выпуском; CI `browser-e2e` запасной                                         |
| Выгрузка PDF настоящим рендерером                                  | `pnpm test:e2e-pdf`                                  | Перед выпуском; CI `browser-e2e` запасной                                                                               |
| Формат сообщения коммита                                           | `pnpm exec commitlint --edit`                        | Lefthook `commit-msg`                                                                                                   |
| Сборка приложений                                                  | `pnpm build`                                         | Полный прогон (`pnpm check:full`)                                                                                       |
| Четыре образа релиза без публикации                                | `pnpm images:build --no-push`                        | Перед выпуском; CI `production-build` запасной                                                                          |
| Мутационные тесты переходов периода и правила статусов, 100%       | `pnpm test:mutation`                                 | Вручную, конфиги Stryker для [API](apps/api/stryker.config.json) и [общего пакета](packages/shared/stryker.config.json) |
| Статический анализ JavaScript и TypeScript                         | [CodeQL](.github/workflows/codeql.yml)               | Выключен на GitHub; сначала `gh workflow enable codeql.yml`                                                             |
| Проверка настроек и практик репозитория                            | [OpenSSF Scorecard](.github/workflows/scorecard.yml) | Ручной запуск (`gh workflow run scorecard.yml`)                                                                         |

Пороги покрытия в порядке "операторы / ветви / функции / строки" составляют
80% / 70% / 80% / 80% для [API](apps/api/vitest.coverage.config.ts) и
70% / 60% / 70% / 70% для [Web](apps/web/vitest.config.ts). В замер API входят
интеграционные тесты с PostgreSQL, Redis и Mailpit. LCOV и JSON-сводки
доступны в артефакте `vitest-coverage`, когда Vitest сформирует отчеты.

![Хуки проверки коммита и push, параллельные задания CI и отдельные запуски CodeQL и Scorecard](docs/images/quality-gates.ru.svg)

PNG-файл: [quality-gates.ru.png](https://github.com/apolenkov/reporter/releases/download/task-1338-media/quality-gates.ru.png).

Схема по конфигам Lefthook и GitHub Actions. Команда отрисовки
`rsvg-convert docs/images/quality-gates.ru.svg -o /tmp/quality-gates.ru.png`.

![Терминал с итогом строгой проверки OpenSpec](docs/images/openspec-check.png)

Фрагмент вывода `OPENSPEC_TELEMETRY=0 pnpm spec:check`.

![Терминал с результатом тестов проверки чистоты репозитория](docs/images/cleanliness-test.png)

Фрагмент вывода `pnpm test:cleanliness`.

## Как сделан проект

Решения:
[жизненный цикл отчета как один набор полей](docs/adr/0028-report-lifecycle-is-one-governed-field-set.md),
[одна общая блокировка статусов, пока не измерен трафик](docs/adr/0024-status-graph-lock-stays-one-global-lane-until-traffic-is-measured.md),
[одна одноразовая локальная база для MVP](docs/adr/0020-mvp-shares-one-disposable-database.md).
ИИ-агенты работают по правилам из [AGENTS.md](AGENTS.md). На `051c689`
(2026-12-08) трейлер соавтора Claude или Codex есть у 23 из 5238 коммитов, самый
ранний датирован 2026-11-30. Большинство остальных коммитов инструмент не
называют.
История до 2026-11-24 перенесена из прежнего репозитория. Все 38 pull request,
слитые с создания репозитория на GitHub 2026-11-24 до этого коммита, слиты с
аккаунта автора.
Подробнее: [как сделан проект](docs/how-it-was-built.ru.md).

## Документация

- [Вводная для разработчика](docs/onboarding.md) описывает роли, окружение и тесты.
- [Словарь](CONTEXT.md) объясняет термины, которые используются в интерфейсе и коде.
- [Указатель документации](docs/README.md) ведет к инструкциям по эксплуатации и архитектурным решениям.

## Вклад

- [CONTRIBUTING.md](CONTRIBUTING.md) описывает локальные проверки и подачу pull request.
- [SECURITY.md](SECURITY.md) объясняет, как сообщить об уязвимости в закрытом обращении.

## Лицензия

[MIT](LICENSE).

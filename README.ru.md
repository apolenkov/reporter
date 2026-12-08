<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.ru.svg">
  <img src="assets/readme/hero.ru.svg" alt="WeeklyReport: еженедельный статус-отчет отдела. Лиды заполняют секции, глава сводит их в один документ недели" width="100%">
</picture>

# WeeklyReport

**Русский** | [English](README.md)

[![CI](https://github.com/apolenkov/reporter/actions/workflows/ci.yml/badge.svg)](https://github.com/apolenkov/reporter/actions/workflows/ci.yml)
[![CodeQL](https://github.com/apolenkov/reporter/actions/workflows/codeql.yml/badge.svg)](https://github.com/apolenkov/reporter/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/apolenkov/reporter/badge)](https://scorecard.dev/viewer/?uri=github.com/apolenkov/reporter)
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

Нужны Node.js 26 (`.nvmrc`), pnpm из поля `packageManager` и OrbStack с
Kubernetes. Текущий контекст `kubectl` должен быть `orbstack`.

```bash
kubectl config use-context orbstack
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

![Состояния периода scheduled, open, published и archived, переходы между ними и шесть допустимых сочетаний полей жизненного цикла](docs/images/period-lifecycle.ru.png)

Схема по `prisma/schema.prisma` и
`apps/api/src/modules/period/domain/period-transition.ts`. Команда отрисовки
`rsvg-convert docs/images/period-lifecycle.ru.svg -o docs/images/period-lifecycle.ru.png`.

## Качество

[CI](.github/workflows/ci.yml) запускает независимые задания `checks`,
`coverage`, `browser-e2e`, `supply-chain` и `production-build` на pull request
и при push в `main`. Локальные хуки описаны в [lefthook.yml](lefthook.yml).

| Проверка                                                           | Команда                                              | Где запускается                                                                         |
| ------------------------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Формат Prettier                                                    | `pnpm format:check`                                  | CI `checks`, pre-push, pre-commit для staged-файлов                                     |
| ESLint и Stylelint, 0 предупреждений                               | `pnpm lint:eslint`, `pnpm lint:stylelint`            | CI `checks` и pre-push через `pnpm lint`, pre-commit для staged-файлов подходящих типов |
| Согласованность Node.js и чистота дерева Git                       | `pnpm lint:runtime-node`, `pnpm lint:cleanliness`    | CI `checks` и pre-push через `pnpm lint`                                                |
| Knip, неиспользуемые экспорты, типы, файлы и зависимости           | `pnpm lint:knip`                                     | CI `checks` и pre-push через `pnpm lint`                                                |
| Строгая проверка типов                                             | `pnpm typecheck`                                     | CI `checks`, pre-push                                                                   |
| Тесты пакетов, Prisma и репозиторных скриптов                      | `pnpm test`                                          | CI `checks`, pre-push                                                                   |
| Покрытие Vitest для API и Web                                      | `pnpm test:coverage`                                 | CI `coverage`                                                                           |
| Валидация требований OpenSpec                                      | `pnpm spec:check`                                    | CI `supply-chain`, pre-push                                                             |
| Снимок и достижимая история Git, Gitleaks с маскированием значений | `pnpm scan:secrets`                                  | CI `supply-chain`, pre-push                                                             |
| Аудит зависимостей                                                 | `pnpm audit:dependencies`                            | CI `supply-chain`, pre-push                                                             |
| Браузерные сценарии, четыре параллельных шарда                     | `pnpm test:e2e`                                      | CI `browser-e2e`                                                                        |
| Выгрузка PDF настоящим рендерером                                  | `pnpm test:e2e-pdf`                                  | CI `browser-e2e`, один шард                                                             |
| Формат сообщения коммита                                           | `pnpm exec commitlint --edit`                        | Lefthook `commit-msg`                                                                   |
| Сборка приложений                                                  | `pnpm build`                                         | CI `production-build`, локально перед сдачей                                            |
| Четыре образа релиза без публикации                                | `pnpm images:build --no-push`                        | CI `production-build`                                                                   |
| Мутационные тесты переходов периода, порог 70%                     | `pnpm test:mutation`                                 | Вручную, [конфиг Stryker](apps/api/stryker.config.json)                                 |
| Статический анализ JavaScript и TypeScript                         | [CodeQL](.github/workflows/codeql.yml)               | Pull request, push в `main`, еженедельно                                                |
| Проверка настроек и практик репозитория                            | [OpenSSF Scorecard](.github/workflows/scorecard.yml) | Push в `main`, еженедельно                                                              |

Пороги покрытия в порядке "операторы / ветви / функции / строки" составляют
80% / 70% / 80% / 80% для [API](apps/api/vitest.coverage.config.ts) и
70% / 60% / 70% / 70% для [Web](apps/web/vitest.config.ts). В замер API входят
интеграционные тесты с PostgreSQL, Redis и Mailpit. LCOV и JSON-сводки
доступны в артефакте `vitest-coverage`, когда Vitest сформирует отчеты.

![Хуки проверки коммита и push, параллельные задания CI и отдельные запуски CodeQL и Scorecard](docs/images/quality-gates.ru.png)

Схема по конфигам Lefthook и GitHub Actions. Команда отрисовки
`rsvg-convert docs/images/quality-gates.ru.svg -o docs/images/quality-gates.ru.png`.

![Терминал с итогом строгой проверки OpenSpec](docs/images/openspec-check.png)

Фрагмент вывода `OPENSPEC_TELEMETRY=0 pnpm spec:check`.

![Терминал с результатом тестов проверки чистоты репозитория](docs/images/cleanliness-test.png)

Фрагмент вывода `pnpm test:cleanliness`.

## Как сделан проект

Автор проекта ставит задачи, утверждает требования в [OpenSpec](openspec/specs/)
и принимает каждое изменение. Кодовые агенты работают в репозитории по правилам
из [AGENTS.md](AGENTS.md) и [docs/agent-rules.md](docs/agent-rules.md).
[Правила ревью](REVIEW.md) требуют проверки в свежем контексте, а если
изменение написала модель, то моделью другого семейства.

Что фиксирует репозиторий на коммите `413df32` (2026-12-06):

- 5221 коммит с 2026-04-06. У девяти есть трейлер соавтора Claude или Codex,
  первый датирован 2026-11-30. Двенадцать слияний апреля 2026 вливают ветки
  `worktree-agent-…`. История не показывает, каким инструментом написаны
  остальные коммиты.
- 21 pull request влит с 2026-11-24 по 2026-12-06, все открыты и влиты с
  аккаунта автора. Еще один, #5, закрыт без слияния.
- Требования лежат в спецификациях возможностей OpenSpec. Изменение
  предлагают в `openspec/changes/`, а когда оно готово, оно переходит в
  `openspec/specs/`.

Решения записаны в [docs/adr/](docs/adr/). Эти определяют форму проекта:

- [ADR 0025](docs/adr/0025-github-actions-runs-checks.md) перенес проверки в
  GitHub Actions и оставил `.gitlab-ci.yml` только как конвейер развертывания
  для установки на GitLab; [ADR 0026](docs/adr/0026-github-actions-checks-coverage-and-supply-chain.md)
  добавил задания покрытия и цепочки поставки.
- [ADR 0020](docs/adr/0020-mvp-shares-one-disposable-database.md): MVP
  использует одну одноразовую базу, поэтому разрушающие скрипты охраняют
  точную цель.
- [ADR 0024](docs/adr/0024-status-graph-lock-stays-one-global-lane-until-traffic-is-measured.md)
  оставляет одну общую линию блокировки, пока трафик не измерен; данных о
  нагрузке пока нет.
- [ADR 0028](docs/adr/0028-report-lifecycle-is-one-governed-field-set.md)
  фиксирует поля жизненного цикла отчета, описанные выше.

История до 2026-11-24, когда создан этот репозиторий, перенесена из прежнего
закрытого репозитория автора.

## Документация

- [Вводная для разработчика](docs/onboarding.md) описывает роли, окружение и тесты.
- [Словарь](CONTEXT.md) объясняет термины, которые используются в интерфейсе и коде.
- [Указатель документации](docs/README.md) ведет к инструкциям по эксплуатации и архитектурным решениям.

## Вклад

- [CONTRIBUTING.md](CONTRIBUTING.md) описывает локальные проверки и подачу pull request.
- [SECURITY.md](SECURITY.md) объясняет, как сообщить об уязвимости в закрытом обращении.

## Лицензия

[MIT](LICENSE).

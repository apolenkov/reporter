<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.svg">
  <img src="assets/readme/hero.svg" alt="WeeklyReport: a department's weekly status report. Leads fill in their sections, the head merges them into one document of the week" width="100%">
</picture>

# WeeklyReport

**English** | [Русский](README.ru.md)

[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
![Node.js 26](https://img.shields.io/badge/node-26-339933)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6)

In WeeklyReport, leads keep their sections of the weekly report. They record
project status, plans, risks and decisions. The head reviews the sections,
publishes the shared report and exports it to PDF.

![Illustrated demo: a lead saves a project status, the head reviews and publishes the weekly report, then exports it as a PDF](assets/readme/demo-en.gif)

The illustration uses fictional data to show the workflow, not a recording of the application.

Quick entry with a voiceover in Russian (synthetic voice, 70 seconds):
[quick-entry-ru.mp4](https://github.com/apolenkov/reporter/releases/download/quick-entry-video/quick-entry-ru.mp4).

![The browser calls Next.js, tRPC requests go to NestJS, and the API uses PostgreSQL, Redis queues, the PDF service and SMTP](docs/images/architecture.png)

The diagram follows the application sources. Render command:
`rsvg-convert docs/images/architecture.svg -o docs/images/architecture.png`.

## Quick start

This local quick start targets macOS with OrbStack and Kubernetes enabled. Install Git and enter the cloned repository:

```bash
git clone https://github.com/apolenkov/reporter.git
cd reporter
```

Install Node.js
26.13.0 (from `.nvmrc`, for example with `nvm install && nvm use`) and pnpm 12.16.1
(from `packageManager`, using `npm install -g pnpm@12.16.1`). The current
`kubectl` context must be `orbstack`.

```bash
kubectl config use-context orbstack
kubectl config current-context # must print orbstack
pnpm install
cp .env.example .env
pnpm deps:up
PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \
  pnpm db:bootstrap:local demo
pnpm dev
```

`pnpm deps:up` applies [deploy/local-dev/deps.yaml](deploy/local-dev/deps.yaml) to the
`wr-dev` namespace: PostgreSQL, Redis, Mailpit and Gotenberg, all on localhost.
`pnpm deps:down` removes them and keeps their data volumes.

Open [localhost:3000](http://localhost:3000). The copied `.env.example` enables local sign-in
with `AUTH_DEV_MODE=true` (API) and `NEXT_PUBLIC_AUTH_STUB=true` (Web). The interface opens in
Russian: in the sign-in role picker select «Лид» (“Reporter” in English), enter a status, then sign
out and select «Руководитель» (“Head”) to review it. The
[quick-start guide](docs/quick-start.md) (in Russian) also explains how to check the disposable database.

## Report Assistant and AI providers

Leads can ask the report assistant questions from the **Chat** button on their
report. It is unavailable until an administrator configures an AI provider.

1. Set the server variables from [.env.example](.env.example).
   `AI_PROVIDER_CONFIG_ENCRYPTION_KEY` encrypts stored provider credentials:
   32 random bytes, for example from `openssl rand -base64 32`. Do not change
   it or `AI_PROVIDER_CONFIG_KEY_VERSION` while credentials are stored
   ([operations](docs/operations.md)).
2. List the allowed endpoint origins in `AI_PROVIDER_ALLOWED_ORIGINS`. Set
   `REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED=true` only once report data may be
   sent to the provider; with `false` the assistant stays off. The other
   `REPORT_ASSISTANT_*` variables bound retrieval and provider calls.
3. In the admin panel, open `/admin?tab=ai`: choose Mistral, OpenRouter,
   OpenAI, Groq, Jina or a custom OpenAI-compatible endpoint, set the models and
   the API key, run the test and activate. Embeddings use the same connection or
   a separate one.

For local development, `db:seed:profile` can seed an enabled provider from the
`E2E_AI_PROVIDER_*` variables described in `.env.example`. Never commit a real
key.

## How it is built

A monorepo on pnpm and Turborepo. Next.js with React serves the interface and
proxies `/trpc` requests to NestJS. The API stores data in PostgreSQL through
Prisma. BullMQ uses Redis for queues. Gotenberg renders PDF, and Nodemailer
sends notifications through SMTP.

| Directory                                                   | What it holds                                     |
| ----------------------------------------------------------- | ------------------------------------------------- |
| [apps/web](apps/web/)                                       | Next.js interface and tRPC client                 |
| [apps/api](apps/api/)                                       | NestJS, tRPC server, background jobs and adapters |
| [packages/shared](packages/shared/)                         | Shared Zod schemas, types and contracts           |
| [packages/ui](packages/ui/)                                 | Interface components and design tokens            |
| [packages/report-persistence](packages/report-persistence/) | Prisma mapping and snapshots of published reports |
| [packages/migrator-runtime](packages/migrator-runtime/)     | Prisma CLI dependencies for the migration image   |
| [prisma](prisma/)                                           | Schema, migrations and test-data profiles         |

## Report lifecycle

A period's state is one canonical field, `periodState`, written together with
`status`, `periodStatus`, `archived`, the audit flags and the timestamps. Only
six combinations of those fields are legal. A database CHECK constraint, a
shared schema and a single transition builder enforce them.
[ADR 0028](docs/adr/0028-report-lifecycle-is-one-governed-field-set.md) records
the decision.

![Period states scheduled, open, published and archived with the transitions between them, and the six legal combinations of the lifecycle fields](docs/images/period-lifecycle.svg)

PNG export: [period-lifecycle.png](https://github.com/apolenkov/reporter/releases/download/task-1338-media/period-lifecycle.png).

The scheme follows `prisma/models/report.prisma` and
`apps/api/src/modules/period/domain/period-transition.ts`. Render command:
`rsvg-convert docs/images/period-lifecycle.svg -o /tmp/period-lifecycle.png`.

## Quality

Checks run on the workstation. `pnpm check:push` runs before every push: the
addresses of the new commits, a secret scan of them, and the format and linters
of the changed files. [The full run](docs/operations.md#full-run-before-a-merge) happens once
per wave before the merge and aims at 10 minutes. Coverage, every browser
scenario, PDF, images and speed run
[before a release](docs/operations.md#full-run-before-a-release)
([ADR 0032](docs/adr/0032-each-check-runs-in-one-place.md)).
[CI](.github/workflows/ci.yml) is a backup, started only by hand.
The local hooks are described in [lefthook.yml](lefthook.yml).

| Check                                                           | Command                                              | Where it runs                                                                                                                 |
| --------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Push checks                                                     | `pnpm check:push`                                    | Lefthook pre-push; the whole set only without a comparison with `origin/main`                                                 |
| Full check set                                                  | `pnpm check:full`                                    | Workstation, once per wave before the merge                                                                                   |
| Prettier formatting                                             | `pnpm format:check`                                  | `check:full`; changed files in `check:push`; pre-commit for staged files                                                      |
| ESLint and Stylelint, 0 warnings                                | `pnpm lint:eslint`, `pnpm lint:stylelint`            | `check:full`; changed files in `check:push`; pre-commit for staged files                                                      |
| Node.js consistency and a clean Git tree                        | `pnpm lint:runtime-node`, `pnpm lint:cleanliness`    | `check:full`                                                                                                                  |
| Knip: unused exports, types, files and dependencies             | `pnpm unused`                                        | `check:full`                                                                                                                  |
| Strict type checking                                            | `pnpm typecheck`                                     | `check:full`                                                                                                                  |
| Package, Prisma and repository-script tests                     | `pnpm test`                                          | `check:full`                                                                                                                  |
| Vitest coverage for API and Web                                 | `pnpm test:coverage`                                 | Before a release; CI `coverage` as backup                                                                                     |
| OpenSpec requirements validation                                | `pnpm spec:check`                                    | `check:full`                                                                                                                  |
| Git snapshot and reachable history, Gitleaks with masked values | `pnpm scan:secrets`                                  | `check:full`; new commits in `check:push`                                                                                     |
| Dependency audit                                                | `pnpm audit:dependencies`                            | `check:full`                                                                                                                  |
| Browser scenarios, one after another; four shards in CI         | `pnpm test:e2e`                                      | Changed screens before the merge, all before a release; CI `browser-e2e` as backup                                            |
| PDF export through the real renderer                            | `pnpm test:e2e-pdf`                                  | Before a release; CI `browser-e2e` as backup                                                                                  |
| Commit message format                                           | `pnpm exec commitlint --edit`                        | Lefthook `commit-msg`                                                                                                         |
| Application build                                               | `pnpm build`                                         | Full run (`pnpm check:full`)                                                                                                  |
| Four release images, not published                              | `pnpm images:build --no-push`                        | Before a release; CI `production-build` as backup                                                                             |
| Mutation tests of period transitions and the status rule, 100%  | `pnpm test:mutation`                                 | By hand, Stryker configs of the [API](apps/api/stryker.config.json) and [shared package](packages/shared/stryker.config.json) |
| Static analysis of JavaScript and TypeScript                    | [CodeQL](.github/workflows/codeql.yml)               | Switched off in GitHub; `gh workflow enable codeql.yml` comes first                                                           |
| Repository settings and practices                               | [OpenSSF Scorecard](.github/workflows/scorecard.yml) | Manual run (`gh workflow run scorecard.yml`)                                                                                  |

The coverage thresholds, in the order statements / branches / functions / lines,
are 80% / 70% / 80% / 80% for the [API](apps/api/vitest.coverage.config.ts) and
70% / 60% / 70% / 70% for the [Web app](apps/web/vitest.config.ts). The API
measurement includes the integration tests against PostgreSQL, Redis and
Mailpit. LCOV and JSON summaries are in the `vitest-coverage` artifact once
Vitest has produced its reports.

![Commit and push hooks, parallel CI jobs, and the separate CodeQL and Scorecard runs](docs/images/quality-gates.svg)

PNG export: [quality-gates.png](https://github.com/apolenkov/reporter/releases/download/task-1338-media/quality-gates.png).

The diagram follows the Lefthook and GitHub Actions configuration. Render command:
`rsvg-convert docs/images/quality-gates.svg -o /tmp/quality-gates.png`.

![Terminal showing the result of the strict OpenSpec check](docs/images/openspec-check.png)

An excerpt of the output of `OPENSPEC_TELEMETRY=0 pnpm spec:check`.

![Terminal showing the result of the repository cleanliness tests](docs/images/cleanliness-test.png)

An excerpt of the output of `pnpm test:cleanliness`.

## How this project is built

Decisions:
[one governed field set for a report's lifecycle](docs/adr/0028-report-lifecycle-is-one-governed-field-set.md),
[one global status lock until traffic is measured](docs/adr/0024-status-graph-lock-stays-one-global-lane-until-traffic-is-measured.md),
[one disposable local database for the MVP](docs/adr/0020-mvp-shares-one-disposable-database.md).
Coding agents work under [AGENTS.md](AGENTS.md). At `051c689` (2026-12-08), 23
of 5,238 commits carry a Claude or Codex co-author trailer, the earliest dated
2026-11-30. Most other commits do not name a tool.
History before 2026-11-24 was transferred from an earlier repository. All 38
pull requests merged since this GitHub repository was created on 2026-11-24, up
to that commit, were merged from the author's account.
More: [how it was built](docs/how-it-was-built.md).

## Documentation

- The [developer onboarding](docs/onboarding.md) (in Russian) describes roles, the environment and tests.
- The [glossary](CONTEXT.md) explains the terms used in the interface and the code.
- The [documentation index](docs/README.md) leads to the operations guides and the architecture decisions.

## Contributing

- [CONTRIBUTING.md](CONTRIBUTING.md) describes the local checks and how to submit a pull request.
- [SECURITY.md](SECURITY.md) explains how to report a vulnerability in a private report.

## License

[MIT](LICENSE).

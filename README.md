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

![A weekly report in WeeklyReport: a lead adds a project status, the head reviews and publishes the shared report, the status reaches the PDF](https://github.com/apolenkov/reporter/releases/download/readme-media/demo-en-20261208-3.gif)

The recording was made on the seeded demo data (`pnpm db:bootstrap:local demo`),
which is in Russian.
The file is an asset of the [readme-media release](https://github.com/apolenkov/reporter/releases/tag/readme-media).

Quick entry with a voiceover in Russian (synthetic voice, 70 seconds):
[quick-entry-ru.mp4](https://github.com/apolenkov/reporter/releases/download/quick-entry-video/quick-entry-ru.mp4).

![The browser calls Next.js, tRPC requests go to NestJS, and the API uses PostgreSQL, Redis queues, the PDF service and SMTP](docs/images/architecture.png)

The diagram follows the application sources. Render command:
`rsvg-convert docs/images/architecture.svg -o docs/images/architecture.png`.

## Quick start

You need Node.js 26 (`.nvmrc`), pnpm from the `packageManager` field, and
OrbStack with Kubernetes. The current `kubectl` context must be `orbstack`.

```bash
kubectl config use-context orbstack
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

Open [localhost:3000](http://localhost:3000). The [quick-start guide](docs/quick-start.md)
(in Russian) covers sign-in without SSO and checking the disposable database.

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

[Pull request checks](.github/workflows/pr-checks.yml) run on every pull request
and by hand (`gh workflow run pr-checks.yml`): formatting, naming, structure, the
quick tests and type checking in about two minutes.
[CI](.github/workflows/ci.yml) runs the independent jobs `checks`, `coverage`,
`browser-e2e`, `supply-chain` and `production-build` on manual dispatch
(`gh workflow run ci.yml`). The local hooks are described in [lefthook.yml](lefthook.yml).
Branch pushes run the changed-scope fast set through `pnpm check:push`; pushes
to `main` and the pre-merge `pnpm check:full` run the full set.

| Check                                                           | Command                                              | Where it runs                                                                         |
| --------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Fast branch push checks                                         | `pnpm check:push`                                    | Lefthook pre-push for branch pushes; falls back to full with a printed reason         |
| Full local check set                                            | `pnpm check:full`                                    | Lefthook pre-push for `main`, before merge, manual                                    |
| Prettier formatting                                             | `pnpm format:check`                                  | CI `checks`, `check:full`, changed files in `check:push`, pre-commit for staged files |
| ESLint and Stylelint, 0 warnings                                | `pnpm lint:eslint`, `pnpm lint:stylelint`            | CI `checks`, `check:full`, changed files in `check:push`, pre-commit for staged files |
| Node.js consistency and a clean Git tree                        | `pnpm lint:runtime-node`, `pnpm lint:cleanliness`    | CI `checks` and `check:full` through `pnpm lint`                                      |
| Knip: unused exports, types, files and dependencies             | `pnpm lint:knip`                                     | CI `checks` and `check:full` through `pnpm lint`                                      |
| Strict type checking                                            | `pnpm typecheck`                                     | CI `checks`; affected packages in `check:push`; `check:full`                          |
| Package, Prisma and repository-script tests                     | `pnpm test`                                          | CI `checks`; affected packages in `check:push`; `check:full`                          |
| Vitest coverage for API and Web                                 | `pnpm test:coverage`                                 | CI `coverage`                                                                         |
| OpenSpec requirements validation                                | `pnpm spec:check`                                    | CI `supply-chain`, `check:full`                                                       |
| Git snapshot and reachable history, Gitleaks with masked values | `pnpm scan:secrets`                                  | CI `supply-chain`, `check:full`, new commits in `check:push`                          |
| Dependency audit                                                | `pnpm audit:dependencies`                            | CI `supply-chain`, `check:full`                                                       |
| Browser scenarios, four parallel shards                         | `pnpm test:e2e`                                      | CI `browser-e2e`                                                                      |
| PDF export through the real renderer                            | `pnpm test:e2e-pdf`                                  | CI `browser-e2e`, one shard                                                           |
| Commit message format                                           | `pnpm exec commitlint --edit`                        | Lefthook `commit-msg`                                                                 |
| Application build                                               | `pnpm build`                                         | CI `production-build`, locally before handoff                                         |
| Four release images, not published                              | `pnpm images:build --no-push`                        | CI `production-build`                                                                 |
| Mutation tests of period transitions, 70% threshold             | `pnpm test:mutation`                                 | By hand, [Stryker config](apps/api/stryker.config.json)                               |
| Light gate for every pull request                               | [PR checks](.github/workflows/pr-checks.yml)         | Every pull request, manual run (`gh workflow run pr-checks.yml`)                      |
| Static analysis of JavaScript and TypeScript                    | [CodeQL](.github/workflows/codeql.yml)               | Manual run (`gh workflow run codeql.yml`)                                             |
| Repository settings and practices                               | [OpenSSF Scorecard](.github/workflows/scorecard.yml) | Manual run (`gh workflow run scorecard.yml`)                                          |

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

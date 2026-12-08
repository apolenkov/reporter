<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.svg">
  <img src="assets/readme/hero.svg" alt="WeeklyReport: a department's weekly status report. Leads fill in their sections, the head merges them into one document of the week" width="100%">
</picture>

# WeeklyReport

**English** | [Русский](README.ru.md)

[![CI](https://github.com/apolenkov/reporter/actions/workflows/ci.yml/badge.svg)](https://github.com/apolenkov/reporter/actions/workflows/ci.yml)
[![CodeQL](https://github.com/apolenkov/reporter/actions/workflows/codeql.yml/badge.svg)](https://github.com/apolenkov/reporter/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/apolenkov/reporter/badge)](https://scorecard.dev/viewer/?uri=github.com/apolenkov/reporter)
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

![Period states scheduled, open, published and archived with the transitions between them, and the six legal combinations of the lifecycle fields](docs/images/period-lifecycle.png)

The scheme follows `prisma/schema.prisma` and
`apps/api/src/modules/period/domain/period-transition.ts`. Render command:
`rsvg-convert docs/images/period-lifecycle.svg -o docs/images/period-lifecycle.png`.

## Quality

[CI](.github/workflows/ci.yml) runs the independent jobs `checks`, `coverage`,
`browser-e2e`, `supply-chain` and `production-build` on pull requests and on
push to `main`. The local hooks are described in [lefthook.yml](lefthook.yml).

| Check                                                           | Command                                              | Where it runs                                                                            |
| --------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Prettier formatting                                             | `pnpm format:check`                                  | CI `checks`, pre-push, pre-commit for staged files                                       |
| ESLint and Stylelint, 0 warnings                                | `pnpm lint:eslint`, `pnpm lint:stylelint`            | CI `checks` and pre-push through `pnpm lint`, pre-commit for staged files of those types |
| Node.js consistency and a clean Git tree                        | `pnpm lint:runtime-node`, `pnpm lint:cleanliness`    | CI `checks` and pre-push through `pnpm lint`                                             |
| Knip: unused exports, types, files and dependencies             | `pnpm lint:knip`                                     | CI `checks` and pre-push through `pnpm lint`                                             |
| Strict type checking                                            | `pnpm typecheck`                                     | CI `checks`, pre-push                                                                    |
| Package, Prisma and repository-script tests                     | `pnpm test`                                          | CI `checks`, pre-push                                                                    |
| Vitest coverage for API and Web                                 | `pnpm test:coverage`                                 | CI `coverage`                                                                            |
| OpenSpec requirements validation                                | `pnpm spec:check`                                    | CI `supply-chain`, pre-push                                                              |
| Git snapshot and reachable history, Gitleaks with masked values | `pnpm scan:secrets`                                  | CI `supply-chain`, pre-push                                                              |
| Dependency audit                                                | `pnpm audit:dependencies`                            | CI `supply-chain`, pre-push                                                              |
| Browser scenarios, four parallel shards                         | `pnpm test:e2e`                                      | CI `browser-e2e`                                                                         |
| PDF export through the real renderer                            | `pnpm test:e2e-pdf`                                  | CI `browser-e2e`, one shard                                                              |
| Commit message format                                           | `pnpm exec commitlint --edit`                        | Lefthook `commit-msg`                                                                    |
| Application build                                               | `pnpm build`                                         | CI `production-build`, locally before handoff                                            |
| Four release images, not published                              | `pnpm images:build --no-push`                        | CI `production-build`                                                                    |
| Mutation tests of period transitions, 70% threshold             | `pnpm test:mutation`                                 | By hand, [Stryker config](apps/api/stryker.config.json)                                  |
| Static analysis of JavaScript and TypeScript                    | [CodeQL](.github/workflows/codeql.yml)               | Pull requests, push to `main`, weekly                                                    |
| Repository settings and practices                               | [OpenSSF Scorecard](.github/workflows/scorecard.yml) | Push to `main`, weekly                                                                   |

The coverage thresholds, in the order statements / branches / functions / lines,
are 80% / 70% / 80% / 80% for the [API](apps/api/vitest.coverage.config.ts) and
70% / 60% / 70% / 70% for the [Web app](apps/web/vitest.config.ts). The API
measurement includes the integration tests against PostgreSQL, Redis and
Mailpit. LCOV and JSON summaries are in the `vitest-coverage` artifact once
Vitest has produced its reports.

![Commit and push hooks, parallel CI jobs, and the separate CodeQL and Scorecard runs](docs/images/quality-gates.png)

The diagram follows the Lefthook and GitHub Actions configuration. Render command:
`rsvg-convert docs/images/quality-gates.svg -o docs/images/quality-gates.png`.

![Terminal showing the result of the strict OpenSpec check](docs/images/openspec-check.png)

An excerpt of the output of `OPENSPEC_TELEMETRY=0 pnpm spec:check`.

![Terminal showing the result of the repository cleanliness tests](docs/images/cleanliness-test.png)

An excerpt of the output of `pnpm test:cleanliness`.

## How this project is built

The maintainer sets the work, approves its requirements in
[OpenSpec](openspec/specs/) and accepts every change. Coding agents work in the
repository under the rules in [AGENTS.md](AGENTS.md) and
[docs/agent-rules.md](docs/agent-rules.md). The [review rules](REVIEW.md) ask for
a review in a fresh context, and for a model from a different family when a
model wrote the change.

What the repository records, at commit `413df32` (2026-12-06):

- 5,221 commits since 2026-04-06. Nine carry a Claude or Codex co-author
  trailer, the first dated 2026-11-30. Twelve merge commits from April 2026
  merge branches named `worktree-agent-…`. The history does not say which tool
  wrote the other commits.
- 21 pull requests merged between 2026-11-24 and 2026-12-06, all opened and
  merged from the maintainer's account. One more, #5, was closed unmerged.
- Requirements live in OpenSpec capability specifications. A change is proposed
  under `openspec/changes/` and moves into `openspec/specs/` when it is done.

Decisions are recorded in [docs/adr/](docs/adr/). These set the shape of the
project:

- [ADR 0025](docs/adr/0025-github-actions-runs-checks.md) moved the checks to
  GitHub Actions and kept `.gitlab-ci.yml` only as the deployment pipeline for
  a GitLab-hosted installation; [ADR 0026](docs/adr/0026-github-actions-checks-coverage-and-supply-chain.md)
  added the coverage and supply-chain jobs.
- [ADR 0020](docs/adr/0020-mvp-shares-one-disposable-database.md) makes the MVP
  share one disposable database, which is why destructive scripts guard the
  exact target.
- [ADR 0024](docs/adr/0024-status-graph-lock-stays-one-global-lane-until-traffic-is-measured.md)
  keeps one global lock lane until traffic is measured; no load evidence
  exists yet.
- [ADR 0028](docs/adr/0028-report-lifecycle-is-one-governed-field-set.md) fixes
  the report lifecycle fields described above.

History before 2026-11-24, when this repository was created, was transferred
from the author's earlier private repository.

## Documentation

- The [developer onboarding](docs/onboarding.md) (in Russian) describes roles, the environment and tests.
- The [glossary](CONTEXT.md) explains the terms used in the interface and the code.
- The [documentation index](docs/README.md) leads to the operations guides and the architecture decisions.

## Contributing

- [CONTRIBUTING.md](CONTRIBUTING.md) describes the local checks and how to submit a pull request.
- [SECURITY.md](SECURITY.md) explains how to report a vulnerability in a private report.

## License

[MIT](LICENSE).

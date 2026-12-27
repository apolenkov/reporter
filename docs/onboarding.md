# Developer onboarding

A guide for anyone opening this repository for the first time. The goal is to
quickly understand what the project is, how it is arranged, how to run it and
where to look for things.

In short: first read [`README.md`](../README.md) and run the project following
[`quick-start.md`](./quick-start.md). This document explains how the commands work.

## 1. The product

WeeklyReport automates a department's weekly status reports.

The business scenario by role:

1. **lead** — fills in their own section of the report for the current
   reporting period.
2. **head** — reviews the sections of all leads, publishes and exports the
   shared report (including to PDF).
3. **admin** — administration: products, settings, background jobs.
4. **viewer** — opens the current available report in read-only mode. In an
   open period they see only submitted sections by default, and through
   "Show all" they can expand the other sections available to them. Published
   reports are read from an immutable snapshot, so "Show all" does not apply to
   them. An assigned viewer can also perform review actions (an
   acknowledgement, a comment and a verdict), but does not change the report
   content.

Key terms ("reporting period", "submission", "archived period" and so on) are
strictly defined in [`../CONTEXT.md`](../CONTEXT.md). Use these terms consistently in code and reviews.

### What the MVP does

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/readme/lifecycle-dark.svg">
  <img src="../assets/readme/lifecycle.svg" alt="Report lifecycle. A lead fills in a section (draft, then submitted). The head reviews and combines the sections (approved or changes), publishes the period and exports it to PDF (published, then pdf)" width="100%">
</picture>

Leads (`lead`) fill in their report sections independently of one another. The
department head (`head`) reviews, publishes and exports the shared report.
There are also the `admin` (administration) and `viewer` (report watching;
assigned review actions are available separately) roles.

- **A lead** fills in their section: product and activity statuses, tasks for
  the current and the next week, risks, decisions and priorities. The draft
  saves automatically; a lead can carry over unfinished work, submit the
  section and request a reopen.
- **The department head** sees the shared dashboard and the lead sections,
  reviews the entries, leaves comments and verdicts, publishes or reopens the
  period, shows the slides and exports the report to PDF.
- **A viewer** reads the available current or published report, searches
  entries in published periods, and opens the history, the slides and the PDF.
  Report content cannot be changed; assigned reviewer actions
  (acknowledgements, comments and verdicts) stay separate operations.
- **An admin** manages users, groups, products, stages, activities, reporting
  periods, reminders, organization settings, the AI provider and the versions
  of the assistant's system instructions.
- **The system** supports SAML sign-in, automatic carry-over of unfinished
  work, reminder delivery, immutable published snapshots, authorized search
  over reports, an assistant for the lead, observability, and protected backup
  and restore procedures.

The current behaviour contracts live in `openspec/specs/`. The repository
proves the implementation and the build, but it does not replace checking a
specific production deployment.

## 2. Architecture

This is a monorepo on pnpm workspaces + Turborepo. The main parts:

- **`apps/web`** — the frontend on Next.js 16 / React 19. App Router.
- **`apps/api`** — the backend on NestJS. The API layer is tRPC. Database
  access goes through Prisma.
- **`packages/shared`** — Zod schemas, types, enums. The shared contract
  between web and api.
- **`packages/report-persistence`** — the server-side Prisma include/mapper
  and the assembly of immutable published snapshots, shared by the API and the
  seed profiles.
- **`packages/migrator-runtime`** — the pinned Prisma CLI manifest and dotenv
  for the production migration image; there is no product code here.
- [Dockerfile.api](../Dockerfile.api) deploys the API workspace with production dependencies. The script
  [`scripts/gates/production-deps-prune.ts`](../scripts/gates/production-deps-prune.ts)
  removes the migration and compiler payload from the virtual store by actual
  symlink reachability and checks that no runtime links are broken. That is
  why the Prisma CLI and TypeScript do not reach the API runner even through
  peer contexts of the shared lockfile.
- **`packages/ui`** — shadcn/ui components and Tailwind tokens.
- **`prisma`** — the database schema, the canonical migration history (the
  init plus forward-only additive migrations only), seeds, destructive guards.
- **`openspec`** — the product behaviour specifications (see section 8).

The domain boundary on the backend is Nest modules
(`apps/api/src/modules/*`) plus Prisma repositories. Business logic lives in
module services, not in the router.

### Stack

- **Frontend** — Next.js 16 / React 19 (`apps/web`).
- **Backend** — NestJS + tRPC + Prisma (`apps/api`).
- **Database** — PostgreSQL; shared schemas and contracts —
  `packages/shared`.
- **Observability** — structured logs, internal metrics on `/metrics` and
  errors in a connected external Sentry.
- **Monorepo** — pnpm workspaces + Turborepo.

### Repository structure

```text
reporter
├── apps/{web,api}               # UI and API; tests live next to their owner
├── packages/{shared,ui}         # shared contracts and UI
├── packages/report-persistence  # server-side Prisma mapper and snapshots
├── packages/migrator-runtime    # dependencies of the minimal migration image
├── prisma/                      # schema, guards, migrations and seed
├── deploy/                      # local infrastructure, Helm and operations
├── scripts/                     # automation, gates and result analysis
├── e2e/                         # user checks and their setup
├── eslint-config/               # rules for the root eslint.config.ts
├── assets/readme/               # images for the root README
├── docs/                        # current guides and ADRs
└── openspec/                    # requirements and active changes
```

Sources and tests with active consumers stay in their own areas. Working
copies in `.worktrees/`, caches, logs and finished reports are local state.
[The artifact map](./artifacts.md) explains what goes into Git and the images,
what CI uploads and where the PDF export is stored;
[AGENTS.md](../AGENTS.md) sets the rules for agents and parallel sessions.

## 3. How data travels between web and api

The path of one request from the frontend:

1. The browser calls the tRPC client. The request URL is the relative
   `/trpc` (`apps/web/src/shared/lib/trpc/trpc.ts`), that is same-origin to
   the web server.
2. Following the rules in `apps/web/next.config.ts` (`rewrites`), Next.js
   proxies `/trpc`, `/auth`, `/health`, `/api` to the backend through the
   required `API_URL`.
3. On the backend, tRPC is mounted as Express middleware on `/trpc`
   (`apps/api/src/bootstrap/api-ingress.ts`), which the bootstrap layer calls;
   the router is assembled in `apps/api/src/infrastructure/trpc/`.
4. The procedure calls the service of the right module → Prisma → PostgreSQL.

Why this way and not a direct browser→api call: the same origin simplifies
cookies/CORS, and the proxy through Next gives one entry point. Type safety is
end to end — the frontend imports the router types from `@weeklyreport/api`.

## 4. Environment and variables

Moved to [Environment and variables](onboarding-environment.md#4-environment-and-variables).

## 5. Database

Moved to [Database](onboarding-database.md#5-database).

## 6. Observability (logs, metrics, errors)

- On a local run the API writes structured logs to `apps/api/.logs/app.log`
  (without rotation). In production Kubernetes the API writes to stdout, and
  kubelet does the rotation. In both cases the records carry `traceId` and
  `spanId` when the request context has them.
- `GET /metrics` returns the internal API metrics. The production Caddy does
  not publish this endpoint to the external internet.
- A Sentry-compatible service receives API and Web errors when `SENTRY_DSN`
  and `NEXT_PUBLIC_SENTRY_DSN` are set. The repository has no local
  Grafana/OTel stack or Bugsink; the dashboards and alert rules lie in
  `deploy/helm/weeklyreport/observability/` as material for DevOps. The dev
  run works without a DSN and without a collector.

## 7. Gates and code style

While working, run the tests next to what you change. The local hooks run
automatically:

- Pre-commit: shared standard hashes, file naming, formatting of staged files,
  ESLint for staged JS/TS and stylelint for staged CSS. The commit-message hook
  checks Conventional Commits and co-author identity.
- Pre-push: `pnpm check:push` verifies the outgoing working tree and index,
  author addresses, secrets in new commits, formatting and linters of changed
  files, generating the Prisma client when typed lint needs it. It normally
  runs no types or tests. Without a usable comparison with `origin/main`,
  it prints the reason and runs the whole full set.

Once per wave, before merging the assembled commit, run `pnpm check:full` and
the short set of changed integration tests and browser scenarios
([the commands](operations.md#full-run-before-a-merge)). The full gate covers
Prisma client generation, formatting, lint, layers, copies, type checking,
specification validation, dependency audit, secret scanning, tests and build.
All required checks must pass; lint allows zero warnings. Coverage, every
browser scenario, PDF, images and speed run
[before a release](operations.md#full-run-before-a-release). See the
[local quality gate](../CONTRIBUTING.md#local-quality-gate).

The tools:

- **ESLint** (`eslint.config.ts`) — the logical lint of TS/JS. Strict rules:
  `no-explicit-any: error`, `no-floating-promises: error`, unused variables
  are an error.
- **Prettier** (`prettier.config.ts`) — the formatting of everything
  (TS/JS/JSON/CSS/YAML/Markdown); `pnpm format:check` checks the result.
- **stylelint** (`.stylelintrc.yml`) — the lint of CSS.

Rules that are easy to trip over:

- **UI strings are Russian first, English second, and live only in the
  dictionaries.** The translated frontend files (`apps/web/src`) carry no
  baked-in text: JSX, toasts, aria-labels and placeholders come from the typed
  `ru` and `en` dictionaries. Values from the database and text typed by a
  person are not translated; Russian is allowed as data from the
  database/seeds/fixtures, in comments and in tests.
- **Conventional Commits**: the format and types are in
  [`CONTRIBUTING.md`](../CONTRIBUTING.md#commit-conventions), imperative mood.
- The language of artifacts: code and commits are English; comments are
  English or Russian; project docs (`README`, `docs/**`, ADR) are in the
  language of the file (Russian is allowed).

## 8. Workflow: OpenSpec

Moved to [Workflow: OpenSpec](onboarding-openspec.md#8-workflow-openspec).

## 9. Debugging

- Local API logs — `pnpm logs` (the tail of `apps/api/.logs/app.log`), warnings and
  errors — `pnpm logs:errors`. Production logs are read from the container
  stdout:

  ```bash
  kubectl -n <ns> logs -f deployment/api -c api
  ```

  The migration log is available through `kubectl -n <ns> logs deployment/api -c migrate`.
  The structured log lines carry `traceId`/`spanId`.

- The trace of a request starts from its structured log line and the
  `traceId`.
- Errors from the frontend and the backend go to the external Sentry.
- If the local disposable database breaks or you need other demo data, stop
  the API and repeat the guarded bootstrap with the `demo` profile.
- Run `pnpm exec prisma generate` if TypeScript "does not see" a Prisma model
  (a pnpm operation may have overwritten the client) — this is a regeneration,
  not a real error.

## 10. First steps

1. Follow the [quick start](quick-start.md). With `NEXT_PUBLIC_AUTH_STUB=true`,
   choose a role on the sign-in page. Try each role. To switch roles from
   the top menu, set `NEXT_PUBLIC_DEV_ROLE_SWITCHER=true` in `.env` and restart
   `pnpm dev`.
2. Read `CONTEXT.md` in full — it is the language the project is written in.
3. Walk one data flow in the code: open `apps/web/src/shared/lib/trpc/trpc.ts`,
   find a procedure call, trace it to the module service in
   `apps/api/src/modules/*` and to Prisma.
4. Open the behaviour specification you need in `openspec/specs/`.
5. Run the relevant tests while working and let the local hooks check each
   commit and push. Before merging, complete the full run in section 7;
   before releasing, complete the release checks.

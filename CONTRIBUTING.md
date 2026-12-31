# Contributing to WeeklyReport

## Setup

Follow the [local quick start](README.md#quick-start) for Node.js, pnpm and OrbStack.
Install Gitleaks (on macOS: `brew install gitleaks`) and confirm `gitleaks version`
before running the local quality gates; the npm dependency installation does not install it.

```bash
kubectl config use-context orbstack
kubectl config current-context # must print orbstack
pnpm install
cp .env.example .env
pnpm deps:up # Postgres, Redis, Mailpit, Gotenberg in the wr-dev namespace
PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \
  pnpm db:bootstrap:local demo
pnpm dev # web on :3000, api on :3002
```

OpenSpec agent skills and `/opsx` commands are generated, not tracked. After
cloning, recreate them (init also drops a `.gitkeep` the cleanliness gate
forbids):

```bash
pnpm exec openspec init --tools claude,agents && rm openspec/changes/archive/.gitkeep
```

`db:bootstrap:local` is the single setup entrypoint: it verifies the exact
disposable database, applies migrations, and seeds the selected profile. See
[`docs/onboarding.md`](./docs/onboarding.md) for the guard contract and the
`stress` profile.

## Commit conventions

Use a concise commit subject in the form:

```
<type>(<scope>): <summary>
```

Recommended types: `feat | fix | chore | docs | refactor | test | perf | ci | build | style`.

Subject ≤ 100 chars. Body is free-form (multi-line line length unrestricted).

`pnpm install` installs lefthook git hooks (the `prepare` script, `lefthook.yml`):

- pre-commit — `prettier --check`, ESLint and Stylelint on staged files (skipped in CI and during merges and rebases);
- commit-msg — the co-author address check, and commitlint (`commitlint.config.ts`): Conventional Commits (plus `merge:` and
  `Merge branch …`), scope from the list; titles take the form `type(scope): subject`;
  CI does not repeat it;
- pre-push — every push runs `pnpm check:push`: first the author, committer and
  co-author addresses of the commits new since `origin/main` (GitHub noreply
  addresses; the listed agents as co-authors), then secret scanning of those
  commits and the format check, ESLint and Stylelint of the changed files.
  Types, tests and whole-repository checks run only in `pnpm check:full`.
  Without `origin/main` or a working comparison the full set runs; a pushed
  commit different from the checked `HEAD` is rejected. Before and after the checks, the outgoing
  commit must match the index and all tracked file bytes and modes; untracked files (including
  ignored source inputs) and hidden index flags (`assume-unchanged`, `skip-worktree`) block the push. Do not edit the checkout while
  it is being checked. A deletion-only push needs no checks. Skipped when `CI` is set or with
  `WR_SKIP_PUSH_CHECKS=1`.

Hooks live in the common git directory and work in every worktree without a separate install.

## Local quality gate

While working, run the tests next to what you change; the pre-push hook runs no
tests. Once per wave, before the merge, run `pnpm check:full`
on the assembled batch: Prisma client generation (`db:generate`), `format:check`,
`lint`, `layers`, `copies`, `typecheck`, `spec:check`, `audit:dependencies`,
`scan:secrets`, `test` and `build`. The same full run covers the changed
integration tests and the browser scenarios of the changed screens:
[the commands](docs/operations.md#full-run-before-a-merge). The coverage thresholds
(`pnpm test:coverage`), every browser scenario, PDF, the release images and speed run
[before a release](docs/operations.md#full-run-before-a-release)
([ADR 0032](docs/adr/0032-each-check-runs-in-one-place.md)). The lint floor is
zero warnings.

`eslint-suppressions.json` lists the existing violations that ESLint tolerates,
counted per file and rule. The counts only go down: after a fix run
`pnpm exec eslint apps/web --prune-suppressions`; never add or raise an entry.

## Pushing and CI

The canonical remote is [apolenkov/reporter](https://github.com/apolenkov/reporter)
(`origin`). Work on a branch and open a pull request to `main`.

Dependabot proposes grouped updates of
workflow actions, container images and npm packages twice a month, on the 1st
and the 15th, with a seven-day cooldown
([config](.github/dependabot.yml)); the versions it ignores are held on purpose.

Merge after review and a recorded full run on the pull request head; repeat it
if the head changes. The [CI workflow](.github/workflows/ci.yml) is a backup of
that run on manual dispatch and is not started. Use the
[deployment guide](docs/gitlab-ci.md) for a GitLab-hosted installation.

Use the [security policy](SECURITY.md) for private vulnerability reports.
Follow the [Code of Conduct](CODE_OF_CONDUCT.md) when participating in the project.

## Common gotchas

- **`pnpm test` runs workspace unit tests, Prisma tests, and the root repository
  cleanliness and operations checks; it does not run database integration
  tests.** The Prisma suite falls back to the URL CI uses,
  `postgresql://ci:ci@localhost:5432/weeklyreport_ci`, when `DATABASE_URL` is
  not set; a real PostgreSQL URL in the environment or in `.env` still wins.
  These checks do not connect to the database. `pnpm check:push` and
  `pnpm check:full` generate the Prisma client first with a Turbo cache keyed by
  schema inputs, as CI does. To run the API integration suite,
  provision the test services and prepare the disposable target as described in
  the [test setup](docs/onboarding.md). From the repository root, run
  `pnpm test:integration`. The suite fails if Mailpit is unavailable.
- **`pnpm dev` starts both web (3000) + api (3002) in parallel.** Stop the run
  from its owning terminal with `Ctrl-C`. If a port is occupied, inspect the
  exact listener with `lsof -nP -iTCP:3000 -sTCP:LISTEN` or port `3002`, then
  stop only the process you own.
- **Reset the dev DB:** select `minimal`, `demo`, `full`, or `stress` in the in-app development
  controls. Each action calls `dev.wipeAndReseed` and reloads.

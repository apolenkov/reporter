# Quick start and the main commands

This guide expands on the [README](../README.md). The [onboarding guide](onboarding.md) explains how the application works.

> Destructive database operations require explicit safeguards. The exact list of
> disposable targets and the required guard are described in the
> "Database safety" section of [`AGENTS.md`](../AGENTS.md).

## Requirements

Install Git, clone the repository and open the project directory.

```bash
git clone https://github.com/apolenkov/reporter.git
cd reporter
```

- Node.js 26 as pinned in [`.nvmrc`](../.nvmrc). With nvm, run `nvm install && nvm use`.
- pnpm — the version from the `packageManager` field in `package.json` (`npm install -g pnpm@12.16.1`; Node 26 does not ship Corepack)
- OrbStack with Kubernetes and `kubectl` enabled (the local Postgres, Redis,
  Mailpit and Gotenberg live in the `wr-dev` namespace)
- The current `kubectl` context must be `orbstack`, otherwise `pnpm deps:up`
  and `pnpm deps:down` refuse to work. Check: `kubectl config current-context`,
  switch: `kubectl config use-context orbstack`.

## Running

```bash
# 1. Dependencies
pnpm install

# 2. Environment: copy the example and adjust it if needed
cp .env.example .env
# The example values and the local dependencies are enough for `pnpm dev`.

# 3. Start the local dependencies (Postgres, Redis, Mailpit, Gotenberg in Kubernetes)
pnpm deps:up

# 4. Create the exact disposable database, apply the migrations and load a profile
PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \
  pnpm db:bootstrap:local demo
# stress — the same product set with a larger data volume

# 5. Start web + api with one command (parallel processes)
pnpm dev
```

## Local services

All published dev ports are bound to `127.0.0.1` and are not directly
reachable from other machines on the network.

- Web — http://localhost:3000
- API — http://localhost:3002
- API metrics — http://localhost:3002/metrics (in production the endpoint is
  closed by the external Caddy)

## Sign-in without a real SSO (dev)

The sample configuration enables the sign-in role picker with
`NEXT_PUBLIC_AUTH_STUB=true`. The API uses `AUTH_DEV_MODE=true` to serve
`/auth/dev-login`. Enable the separate in-app role switcher with
the `NEXT_PUBLIC_DEV_ROLE_SWITCHER=true` flag. In production these flags are
forbidden — there is only Keycloak SAML.

## The main commands

```bash
pnpm dev            # web + api in dev mode through persistent Turbo tasks
PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \
  pnpm db:bootstrap:local demo
pnpm typecheck      # type check across all packages
pnpm lint           # the full set of quality checks, a report for each
pnpm test           # workspace unit tests + Prisma, cleanliness and operations checks
pnpm build          # production build
pnpm format         # Prettier across the whole tree
pnpm spec:check     # strict check of all OpenSpec specifications
pnpm check:push     # before pushing: authors, secrets, format and linters of the changes
pnpm check:full     # the whole set, once per wave before the merge
```

Before pushing, Lefthook runs `pnpm check:push`: the author addresses and a
secret search in the new commits, and the format and linters of the changed
files. Without a comparison with `origin/main` it runs the whole set. Once per
wave before the merge, run `pnpm check:full`: it adds all static checks, types,
all tests, the build, the secret search over history and the dependency audit.
Together with it run the changed integration tests and the scenarios of the
changed screens: [the commands](operations.md#full-run-before-a-merge).
Coverage, every browser scenario, PDF, images and speed are checked
[before a release](operations.md#full-run-before-a-release). GitHub checks do not run automatically. The manual `ci.yml` workflow is a backup
([ADR 0032](adr/0032-each-check-runs-in-one-place.md)).

The root `pnpm test` runs the workspace unit tests, the Prisma tests and the
repository cleanliness and operations checks. The database-backed API
integration tests are not part of it: run them separately through
`pnpm test:integration`.

`pnpm test` substitutes the URL that CI uses,
`postgresql://ci:ci@localhost:5432/weeklyreport_ci`, when `DATABASE_URL` is not
set. A real PostgreSQL URL in the environment or in `.env` still wins. These
checks do not connect to the database. Before the checks, `pnpm check:push` and
`pnpm check:full` generate the Prisma client with a Turbo cache keyed by the
schema inputs, like CI does.

## Debugging

Useful for local debugging: read the structured API log in
`apps/api/.logs/app.log`; in production Kubernetes the API writes to stdout
(`kubectl -n <ns> logs deployment/api -c api`, the exact commands are in
`docs/onboarding.md`). Check readiness through `/health/ready`, and the metrics
through `/metrics`.

## Where to look next

- **[`docs/onboarding.md`](./onboarding.md)** — the detailed guide for new
  developers: architecture, the data flow, roles, the environment,
  observability, gates, debugging, the workflow.
- **[`CONTEXT.md`](../CONTEXT.md)** — the dictionary of the project's terms
  (the reporting period, submission, scenarios and so on). Use it when naming features.
- **[`docs/adr/`](./adr/)** — the architecture decisions (why this way and not
  another).
- **`openspec/specs/`** — the source of truth for the current behaviour
  contracts; checked by `pnpm spec:check`.
- **[`docs/coming-soon.md`](./coming-soon.md)** — the single register of
  deferred product ideas; none of them is implemented without a direct command
  from the owner.
- **[`CONTRIBUTING.md`](../CONTRIBUTING.md)** — the contribution rules.

# Optional GitLab deployment

The public repository runs checks on [GitHub Actions](adr/0026-github-actions-checks-coverage-and-supply-chain.md)
on every pull request (light checks) and on manual dispatch (`gh workflow run ci.yml`: what needs Docker or a database). The GitLab pipeline below is for a GitLab-hosted installation. Set the release
registry and deployment variables for that installation before use.

Owner decision 2026-10-20, confirmed 2026-10-21: checks run locally;
CI deploys. Owner decision 2026-10-28: images are built locally on
Mac (`pnpm images:build` via OrbStack Docker buildx) and pushed to the registry
before deployment. Pipelines are limited to same-project merge requests and
default-branch pushes; schedules, tags, web/API starts and ordinary branch pushes
do not create pipelines.

## Job destinations

| Former job        | Where it runs now                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| node-toolchain    | Removed CI-only artifact transport; local Node from `.nvmrc`, pnpm from `package.json`; Dockerfiles still own image toolchains.                                                 |
| quality           | GitHub Actions and Lefthook pre-push: `pnpm check:push` fast branch set and `pnpm check:full` complete set for `main` and before merge. Commitlint remains the commit-msg hook. |
| dependency-scan   | `pnpm audit:dependencies` in GitHub Actions and the full `pnpm check:full`. An endpoint failure blocks verification.                                                            |
| secret-scan       | `pnpm scan:secrets` in GitHub Actions and the full `pnpm check:full`; `pnpm check:push` scans new commits on branch pushes. Install Gitleaks before pushing.                    |
| mutation-period   | `pnpm test:mutation` on demand; existing serial Stryker pilot and threshold unchanged.                                                                                          |
| coverage          | `pnpm test:coverage` in GitHub Actions and on demand.                                                                                                                           |
| api-integration   | `pnpm test:coverage` runs combined API unit/integration coverage once then Web coverage; `pnpm test:integration` offers integration-only checks.                                |
| migrate-reset     | `pnpm db:migrate:reset` on demand: guarded reset followed by explicit full seed.                                                                                                |
| production-build  | No GitLab job. GitHub Actions builds the four images without pushing; `pnpm build` runs in `pnpm check:full` and stays acceptance evidence.                                     |
| renovate          | Operator-triggered local container command below; no scheduled update job in CI.                                                                                                |
| build-images      | Local workstation (Mac with OrbStack): `pnpm images:build` builds and pushes `api`, `migrate`, `web`, `backup` tagged with commit SHA.                                          |
| deploy-production | GitLab, conditional manual production deployment; verifies image existence in registry before mutating the cluster.                                                             |

## Local verification

Run `pnpm install --frozen-lockfile` and
`pnpm --filter @weeklyreport/api db:generate` with an explicit generation-only
DATABASE_URL. Keep that explicit value exported for `pnpm check:push` and
`pnpm check:full`: mocked Prisma seed tests require it even though they never
connect to a database. For an isolated checkout without local environment files:

```sh
export DATABASE_URL=postgresql://weeklyreport:localdev@127.0.0.1:5432/weeklyreport_generate_only
export API_URL=http://127.0.0.1:3002
pnpm --filter @weeklyreport/api db:generate
pnpm check:full
```

Install Helm for chart contract tests and Gitleaks for scanning. The secret scan
archives HEAD before scanning, matching the clean CI checkout and excluding
uncommitted local files, dependencies and build caches. Full reachable Git
history and the synthetic HEAD/history controls remain required.
Run `pnpm check:full` and `pnpm build`, recording the source SHA, command, exit
status and logs in the external handoff evidence directory. The hook clears Git-local repository variables before checks so temporary Git
fixtures cannot mutate the calling worktree. Existing CI
hook skips remain unchanged; agents are not exempt from any hook (only
`WR_SKIP_PUSH_CHECKS=1` skips the push check), and a skipped hook is **NOT VERIFIED**. Agents must run
`pnpm check:full` explicitly before publishing; branch pushes run
`pnpm check:push` automatically.

On the owner's shared host, use `run-checks <worktree> 'pnpm check:full'` so the
existing global pre-push semaphore covers the whole check. Other machines must
coordinate heavy checks with their resource owner. The local hook omits
coverage, mutation, and DB integration tests.

Before each database-backed phase, coordinate the exact synthetic target with
other sessions, print its credential-masked address, verify the destructive
guard, set `NODE_ENV=test` and per-command
`PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION="e2e test database only"`, then run
`pnpm db:migrate:reset` against that same target. Supply matching DATABASE_URL
and E2E_DATABASE_URL explicitly, Redis DB15 for the main target (lane a/b use
DB1/2), and reachable Postgres/Redis/Mailpit. Follow [AGENTS.md](../AGENTS.md) and
[docs/quick-start.md](quick-start.md); localhost alone does not authorize a reset.

`pnpm test:integration` and `pnpm test:coverage` set
`REQUIRED_INTEGRATION_DEPS=true` for the API suite. Missing Mailpit is a hard
failure, never a successful run with skipped SMTP assertions. Use these root
commands for integration acceptance and combined API/Web coverage.

Coverage thresholds and Vitest JSON reporting remain intact. Use
`VITEST_JSON_OUTPUT_FILE` with an absolute external evidence path for per-suite
JSON; native coverage summaries remain under each app's coverage directory.
GitHub Actions uploads LCOV and JSON summaries from the coverage job. For a
local run, preserve logs, coverage reports, and the source SHA.

Renovate remains configured by `renovate.json`. With operator-provided
RENOVATE_TOKEN in the environment (never print it), run the former pinned image:

```sh
docker run --rm -e RENOVATE_TOKEN -e RENOVATE_PLATFORM=gitlab \
  -e RENOVATE_ENDPOINT=https://gitlab.example.com/api/v4 \
  -e RENOVATE_ONBOARDING=false \
  -v "$PWD/renovate.json:/usr/src/app/renovate.json:ro" \
  renovate/renovate:44.155.2@sha256:93e8dc64410276bb44854b4f6fce2306f8fe24c87301d558a920381130b30851 \
  example/weeklyreport
```

This creates external dependency MRs and is an explicit operator action, never
a pre-push side effect. No GitLab project setting or schedule is changed here.

## Build and deployment

Images are built locally on Mac via OrbStack Docker buildx using `pnpm images:build`.
The release coordinates live in one committed file,
`deploy/images/release.env`:

- `IMAGE_REGISTRY` (currently `registry.example.com:5005/example/weeklyreport`), and
- `IMAGE_PLATFORM` (`linux/amd64`).

Nothing overrides them: no environment variable, CI variable or CLI option
changes the registry, and there is no literal fallback. A missing file or an
empty value makes `images:build` (and `deploy-production`) refuse before any
git, Docker, registry or Helm call. `linux/amd64` is a decision recorded here,
not a documented cluster fact: the cluster architecture is not in the
repository, so the owner confirms it before a release.

In a fresh clone, add the installation's GitLab repository as the `gitlab`
remote before a release build that pushes. Replace the example URL and fetch
`main` first.

```bash
git remote add gitlab https://gitlab.example.com/example/weeklyreport.git
git fetch gitlab main
```

If the `gitlab` remote is already set to that installation, run only the fetch.
This creates or updates the `gitlab/main` reference used by `images:build`.

The command requires a clean git tree. A build that pushes also requires HEAD to
match `gitlab/main` or be an ancestor or descendant of it; `--no-push` does not
read `gitlab/main`. For the web image, set the required `WR_NEXT_PUBLIC_*`
build parameters in `deploy/images/web-public.env` or in the environment.
Authenticate to the registry before pushing. The command builds all 4
images (`api`, `migrate`, `web`, `backup`) with `--platform` set to `IMAGE_PLATFORM`,
tags them with the full commit SHA, and pushes them. After each push it reads the
registry index (`docker buildx imagetools inspect --raw`) and fails unless the
index lists `IMAGE_PLATFORM`.

Options: `--target`/`--only` selects images (comma-separated); `--no-push` builds
and loads locally without registry publication, for local testing and for the
`production-build` job in GitHub Actions.
In Lefthook pre-push, `images:build` triggers only when `WR_IMAGES_ON_PUSH=1` is explicitly set.

`deploy-production` runs in GitLab CI using `alpine/helm` on `img-build` runners with
`interruptible: false` and `resource_group: weeklyreport-production-deploy`.
It exists only when a file-type `KUBECONFIG` variable is set and needs the variables
`HELM_VALUES_FILE` (file), `HELM_NAMESPACE` and `HELM_KUBE_CONTEXT`.
Before executing any Helm command, `deploy-production` reads `IMAGE_REGISTRY` from the
same `deploy/images/release.env` and queries the registry v2 manifests API for all 4
images (`api`, `migrate`, `web`, `backup`) tagged with `$CI_COMMIT_SHA`. If any
manifest is missing (HTTP != 200), it fails immediately with an informative message.
Registry credentials come from `IMAGE_REGISTRY_USER`/`IMAGE_REGISTRY_PASSWORD` or the
`CI_REGISTRY_*`/`CI_JOB_TOKEN` variables; the job refuses when either is empty.
Helm receives `--set images.registry=` with the same value, so the checked and the
installed image paths cannot differ. The platform is checked at build time only.
Once verified, Helm inspects the release: only Helm's own release-not-found error
counts as absent release -> `helm install --wait=watcher`; a deployed release ->
`helm upgrade --wait=watcher`. A history error, inconsistent state or unreadable revision
stops the job. There is no automatic rollback.

PDF export, browser acceptance and deployment read-back remain separate
required evidence. Successful image publication proves none of those checks.

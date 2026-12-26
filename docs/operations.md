# Operations runbook

Production uses the Helm chart in `deploy/helm/weeklyreport/`. This runbook
covers diagnosis and recovery; [Kubernetes delivery](kubernetes.md) covers
cluster prerequisites, installation, and the local stand. Production deployment
and recovery remain unverified until a real target supplies read-back evidence.
The dated local-stand results in that guide are not production acceptance.

## The stack

The chart installs one release per namespace with fixed Service names:

| Workload                | Role                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `edge` Deployment       | Caddy on private port 8080 behind the cluster Ingress; Ingress owns TLS. Routes API paths to `api` and other requests to `web`; `/metrics` is internal-only. |
| `web` Deployment        | Next.js standalone server, private Service on port 3000.                                                                                                     |
| `api` Deployment        | NestJS + tRPC, private Service on port 3001, one replica with `Recreate` rollout.                                                                            |
| `migrate` initContainer | Runs `prisma migrate deploy` before the API container starts.                                                                                                |
| `pgbouncer` Deployment  | Transaction-mode pool for API database traffic.                                                                                                              |
| `postgres` StatefulSet  | Database on the `pgdata-postgres-0` PVC.                                                                                                                     |
| `redis` StatefulSet     | BullMQ queues on persistent storage, `noeviction` with an explicit memory cap.                                                                               |
| `gotenberg` Deployment  | Private PDF renderer; Chromium may fetch only the chart-derived internal Web print origin.                                                                   |
| `backup` CronJob        | One-shot `pg_dump` into the `pgbackups` PVC with required schedule and retention.                                                                            |

Migrations, backups, and restores connect directly to `postgres:5432` because
DDL and `pg_dump` need a session that outlives one transaction. The API uses
PgBouncer. `pdfdata` holds exported files separately from the database.

## First deploy

1. Confirm the Kubernetes context and namespace, registry access, StorageClass,
   Ingress/TLS, trusted proxy ranges, IdP, SMTP, and monitoring ownership using
   [Before the first install](kubernetes.md#before-the-first-install). Memory
   requests and limits live in chart `values.yaml`; size the cluster and storage
   for the chosen values. The repository has no measured production capacity.
2. Copy `deploy/helm/weeklyreport/values.production.example.yaml` to a reviewed
   values file outside Git. `values.schema.json` is the required-input contract;
   missing required values fail rendering. Supply exactly one Secret source as
   described in [Secrets](kubernetes.md#secrets). Do not copy local `.env` values
   into production. Keep the encryption key and its version recoverable outside
   the cluster, together with the values and Secret recovery procedure.
3. Build the release on a workstation with `pnpm images:build` (see
   [Build and deployment](gitlab-ci.md#build-and-deployment)) and check that the
   registry lists all four images for the release commit. All four repository
   images use the same commit SHA in
   `images.tag`. `NEXT_PUBLIC_*` inputs belong to the image build, not Helm
   runtime configuration. `NEXT_PUBLIC_SENTRY_DSN` is compiled into the Web image;
   changing it requires a new image build and deployment. The build and chart
   own the same fixed `API_URL=http://api:3001`; it is not an operator override.
4. Review the render before activation, then install or upgrade the release:

   ```sh
   kubectl config current-context
   helm lint deploy/helm/weeklyreport --strict -f <values-file> --set images.tag=<commit-sha>
   helm template weeklyreport deploy/helm/weeklyreport -n <ns> -f <values-file> --set images.tag=<commit-sha>
   ```

   First install (the release does not exist yet). Do not add `--atomic` or
   `--rollback-on-failure`: on install they uninstall the release, and the
   `pdfdata`/`pgbackups` claims go with it.

   ```sh
   helm --kube-context <approved-context> -n <ns> install weeklyreport deploy/helm/weeklyreport --create-namespace      -f <values-file> --set images.tag=<commit-sha> --wait=watcher --timeout 10m
   ```

   If it times out or fails, keep the failed release, its resources, PVC/PV and
   logs for diagnosis; deleting them is a separate, target-bound operator decision.
   Upgrade an existing, deployed release (never with `--install`):

   ```sh
   helm --kube-context <approved-context> -n <ns> upgrade weeklyreport deploy/helm/weeklyreport \
     -f <values-file> --set images.tag=<commit-sha> --wait=watcher --timeout 10m
   ```

   Add `--rollback-on-failure` to an upgrade only after the previous images and
   values are shown compatible with the current post-migration schema and durable
   data; otherwise fix forward. Use the same reviewed values and tag for rendering
   and installation. Rendered output can contain Secrets when `secrets.create=true`;
   protect it accordingly. Neither flag undoes migrations.

5. Verify the release before serving users:

   ```sh
   helm --kube-context <approved-context> -n <ns> status weeklyreport
   kubectl --context <approved-context> -n <ns> get pods,pvc,jobs,cronjobs
   kubectl --context <approved-context> -n <ns> logs deployment/api -c migrate
   kubectl --context <approved-context> -n <ns> rollout status deployment/api --timeout=5m
   kubectl --context <approved-context> -n <ns> rollout status deployment/web --timeout=5m
   curl -fsS https://<host>/health/ready
   curl -fsS https://<host>/health/pdf-renderer
   ```

   Follow the sign-in, role, report, PDF, mail, and edge checks in
   [Kubernetes delivery](kubernetes-local-stand.md#local-stand-and-move-to-production).
   Readiness alone does not prove those flows or external production controls.

## Owner flags and when to remove them

Every on/off flag exists for one reason and is deleted once that reason is
gone. Env flags accept only `true` or `false`; any other value fails startup.

| Flag                                                                              | Kept for                                                       | Remove when                                                                                                     |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `PRODUCT_FEEDBACK_ENABLED`, `NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED`                | Owner switch for the in-app feedback ingress and inbox.        | The feedback channel is either permanent in every environment or dropped; then delete the gate and both values. |
| `CLIENT_LOG_FORWARDING`, `NEXT_PUBLIC_CLIENT_LOG_FORWARDING`                      | Owner switch for browser-to-API log forwarding.                | A central log pipeline replaces forwarding, or forwarding is always on.                                         |
| `OTEL_SDK_DISABLED`                                                               | Kill switch for the OpenTelemetry SDK when an endpoint is set. | The collector is a fixed part of every deployment and the SDK can no longer be disabled safely.                 |
| `AUTH_DEV_MODE_ALLOW_TEST`                                                        | Lets automated tests use dev login under `NODE_ENV=test`.      | Tests authenticate through a real IdP fixture and never need dev login.                                         |
| `AppSettings.autoCreatePeriods`, `AppSettings.autoPublishAfterDeadline` (DB flag) | Owner control over scheduled period creation and auto-publish. | The owner confirms the schedule is fixed; then make the behaviour unconditional and drop the column.            |

## Health and where to look

- `GET /health/live` — the process is up. Says nothing about dependencies.
- `GET /health/ready` — checks Postgres, Redis, both required BullMQ workers and
  their queues, and heap against `HEAP_HEALTH_THRESHOLD_BYTES`. This is what the
  API startup and readiness probes use. During startup it stays unavailable
  until both workers connect; the chart allows 12 startup attempts at five-second
  intervals. Liveness uses `/health/live` independently.
- `GET /health/pdf-renderer` — dedicated, non-gating probe of the Gotenberg
  service's own `GET /health`. It reports `up`/`down` (200/503) and never joins
  `/health/ready`: a renderer outage degrades PDF exports (jobs fail retryably)
  without marking the api unready.
- `GET /metrics` — internal API metrics. Deliberately **not** routed through
  Caddy from the public internet; Caddy returns 404 for it at the edge.
- `/admin/queues` — Bull Board. Session-authenticated, `head` role only; exposes
  every monitored queue (`email-reminder`, `pdf-export`, `ai-provider-test`,
  `semantic-index`) for investigation. The in-app Jobs tab exposes the same
  allowlisted failed-job metadata through the canonical Head tRPC authority and
  never displays processor payloads. Retry validates a durable
  `ReminderExecution` or `ReturnedSectionEmail` row only for the
  `email-reminder` queue; similarly named ids in other queues stay in their own
  domains.

### Red `/health/ready` — triage

Read the JSON body first: it names the failing indicator.

| Indicator  | Likely cause and first move                                                                                                                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `database` | pgbouncer or postgres down, or the pool is exhausted. `kubectl -n <ns> logs deployment/pgbouncer` and `kubectl -n <ns> logs statefulset/postgres`. The pooler probe runs a real `SELECT 1` through its database path.   |
| `redis`    | Redis evicting or out of memory. It runs `noeviction` on purpose — a full Redis fails writes loudly rather than dropping jobs. Check `INFO memory` against the configured `redis.maxmemoryMb` cap (200 MiB by default). |
| `bullmq`   | A required worker is starting, paused, stopped, or disconnected, or a queue is wedged. Read the safe `workers` states, then inspect API logs, `/admin/queues`, and the DLQ.                                             |
| `memory`   | Heap crossed the threshold. This sheds traffic on purpose, ahead of the container OOM-killer. Restart the api, then find what grew.                                                                                     |

## Backups

Moved to [Backups](operations-backups.md#backups).

## Rotating secrets

`AUTH_JWT_SECRET` signs session cookies and `PDF_EXPORT_JWT_SECRET` signs the
short-lived token the PDF renderer uses. Rotating either **invalidates every
live session or in-flight export** — there is no dual-key grace period.

To rotate `AUTH_JWT_SECRET`:

1. Announce that signed-in users will need to log in again.
2. Update `AUTH_JWT_SECRET` through the owner of the installed Kubernetes Secret.
3. Run `kubectl -n <ns> rollout restart deployment/api`, wait for
   `kubectl -n <ns> rollout status deployment/api`, and verify readiness and sign-in.
   Changing a Secret alone does not restart pods.

`AI_PROVIDER_CONFIG_ENCRYPTION_KEY` and `AI_PROVIDER_CONFIG_KEY_VERSION` have
an even narrower current-MVP boundary: the credential codec has exactly one
active key and decrypts only records with that same version. Do **not** treat a
version increment as a safe rotation and do not replace either value while
encrypted provider credentials are retained. The API will reject a mismatched
version; a changed key makes existing ciphertext fail authentication. There is
no keyring, dual-key grace period, or in-place re-encryption procedure.

Before any intentional reconfiguration, preserve the exact current key/version
pair and inventory every affected provider credential outside the repository.
If the new pair has already been deployed, restore the original pair to recover
the retained configuration; if that pair is unavailable, the ciphertext cannot
be recovered and every provider credential must be entered again under the new
pair. Treat that outcome as provider reconfiguration, not a reversible key
rotation.

`DB_PASSWORD` is shared by PostgreSQL, PgBouncer, migrations, and backups.
Changing the Kubernetes Secret or restarting PostgreSQL does **not** change an
existing database role's password. Plan a coordinated maintenance operation to
change the role password, update the Secret, restart its consumers, and verify
new connections; suspend backups during that window. Do not use a generic
Secret restart command as a database-password rotation procedure.

The password must contain only URL-safe unreserved characters
(`A-Z a-z 0-9 . - _ ~`); `postgres.db` must contain only lower-case letters,
digits, and underscores. Helm validates the database name and a values-supplied password.
For an existing Secret, the migrate initContainer validates the password before
its first database connection. `NEXT_PUBLIC_*` changes need a **rebuild** —
they are inlined at build time and a restart will not pick them up.

### API shutdown budget

The API completes its ordered shutdown phases within a 12.5-second worst-case
budget: application close, rate-limit Redis, log barrier and file flush, OTel,
and Sentry. BullMQ workers and queue handles first attempt a graceful close for
500 ms, then use BullMQ's supported force-close/disconnect operation. Force
disconnecting does not delete active jobs; BullMQ's stalled-job recovery can
reclaim them on the next worker start. The chart grants the API a
20-second `terminationGracePeriodSeconds`, leaving margin for signal delivery and runtime
teardown while preserving the final log and telemetry phases.

## Migrations

Moved to [Migrations](operations-migrations.md#migrations).

## Rollback

Images are the unit of rollback; the database is not. Production image rollback
is **BLOCKED** until the selected release's images remain available in the
registry and deployment read-back exists. The chart closes the
image-source blocker only after the first successful image push and a
verified deployment; a local rebuild is not evidence of production rollback.

For a schema-compatible application/configuration rollback, inspect the release
history and the target revision's images and values before running:

```sh
helm -n <ns> history weeklyreport
helm -n <ns> rollback weeklyreport <revision> --wait --timeout 10m
kubectl -n <ns> rollout status deployment/api --timeout=5m
curl -fsS https://<host>/health/ready
```

Helm rollback and an upgrade's `--rollback-on-failure` rollback restore manifests
and image tags; neither restores the database. Never overwrite a published image tag.
If a migration shipped, either fix forward with a new migration or use an
explicitly authorized pre-deploy dump restore and accept the agreed loss of
later writes. Prepare and verify that dump with
[Manual and pre-deploy backup](operations-backups.md#manual-and-pre-deploy-backup) before the release.
The PDF artifact generation compatibility constraint above also applies.

## Full run before a merge

Once per wave, on the assembled commit, on the workstation. The target is 10 minutes (owner decision 2026-12-24), so
its two parts run at the same time, in two checkouts of the same commit. Coverage, the whole browser suite, the PDF
export, the release images and the speed check wait for the [full run before a release](#full-run-before-a-release).

Three rules hold for every full run:

- A browser scenario changes in the same edit as the screen it covers.
- The run log is read from its beginning, not from its tail.
- A run without a saved log does not count.

Part one needs no services: static checks, every test without a browser or a database, and the build. Use a shell
without the variables of the next section. The unit tests take most of the time, and `VITEST_MAX_WORKERS` lets each
package use 4 workers instead of 2, because the static checks have finished by then:

```bash
pnpm install --frozen-lockfile
VITEST_MAX_WORKERS=4 DATABASE_URL=postgresql://ci:ci@127.0.0.1:55470/weeklyreport_e2e \
  API_URL=http://127.0.0.1:3472 pnpm check:full
```

The run goes in five ordered parts — `quick`, `lint`, `tests`, `tests-web`, `build` — each printing its
name and time, and the first failed part stops the rest. Rerun one part alone with
`pnpm check:full --part <name>`.

Part two is a short set: the API integration tests that changed, then the browser scenarios of the changed screens. It
follows the steps of the next section with two shorter commands:

1. Start the services and export the variables of the integration tests.
2. Reset and seed the database, then run the changed integration tests. The API and the web app are not running yet:

   ```bash
   node --import tsx prisma/operations/migrate-reset.ts && pnpm db:seed:profile minimal
   REQUIRED_INTEGRATION_DEPS=true pnpm --filter @weeklyreport/api exec vitest run \
     --config vitest.integration.config.ts --fileParallelism=false <files>
   ```

3. Reset and seed the database again, start the API and the web app, put `agent-browser` on the path, and run the
   scenarios of the changed screens:

   Record the expected number of scenarios in the selected files before running them.
   Replace `2` below with that independently counted number (never zero), and replace
   `<files>` with the selected file paths. Keep the guarded reporter: a skipped, todo,
   or missing scenario must not produce a successful acceptance run.

   ```bash
   TEST_MIN_EXECUTED=2 pnpm exec node --import tsx --test --test-concurrency=1 \
     --test-reporter=spec --test-reporter-destination=stdout \
     --test-reporter=./scripts/gates/test-run/reporter.ts --test-reporter-destination=stderr <files>
   ```

4. Stop the API and the web app and remove the containers with the `docker rm` command below.

## Full run before a release

On the exact commit of the release, before its images are published or deployed, on macOS with OrbStack or any Docker
engine. A commit that passed only the run before a merge is not released. The containers are disposable and use their
own names and ports, so running local dependencies stay untouched. Remove them afterwards, and stop the engine if it
was not running before.

First the services, with the images pinned in `deploy/local-dev/deps.yaml`. Wait until PostgreSQL answers
(`docker exec wr-run-postgres pg_isready -U ci`) before the next step. The database is thrown away, so it does not wait
for the disk; otherwise the integration tests time out while other checks load the machine:

```bash
image() { grep -o "image: $1[^ ]*" deploy/local-dev/deps.yaml | head -1 | cut -c8-; }
docker run -d --name wr-run-postgres -e POSTGRES_USER=ci -e POSTGRES_PASSWORD=ci \
  -e POSTGRES_DB=weeklyreport_e2e -p 127.0.0.1:55470:5432 "$(image pgvector/pgvector)" \
  -c fsync=off -c synchronous_commit=off -c full_page_writes=off
docker run -d --name wr-run-redis -p 127.0.0.1:56470:6379 "$(image redis)"
docker run -d --name wr-run-mailpit -p 127.0.0.1:51470:1025 -p 127.0.0.1:58470:8025 "$(image axllent/mailpit)"
docker run -d --name wr-run-gotenberg -p 127.0.0.1:53470:3000 --add-host=host.docker.internal:host-gateway \
  -e API_TIMEOUT=150s \
  -e 'CHROMIUM_ALLOW_LIST=^http://host\.docker\.internal:[0-9]+/' -e CHROMIUM_DENY_PRIVATE_IPS=false \
  -e CHROMIUM_DENY_PUBLIC_IPS=true "$(image gotenberg/gotenberg)"
```

Integration tests with races and the coverage thresholds. Take every other variable from the `env` block of the
`coverage` job in `.github/workflows/ci.yml` and replace its ports with the ones above:

```bash
export DATABASE_URL=postgresql://ci:ci@127.0.0.1:55470/weeklyreport_e2e E2E_DATABASE_URL=postgresql://ci:ci@127.0.0.1:55470/weeklyreport_e2e
export NODE_ENV=test REDIS_HOST=127.0.0.1 REDIS_PORT=56470 REDIS_DB=15 SMTP_HOST=127.0.0.1 SMTP_PORT=51470
export MAILPIT_API_URL=http://127.0.0.1:58470 PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only'
node --import tsx prisma/operations/migrate-reset.ts && pnpm db:seed:profile minimal
pnpm test:coverage
```

Browser scenarios and the PDF export need `pdftotext` (`brew install poppler`). Every terminal below needs the same
variables: export the `env` block of the `browser-e2e` job of `ci.yml` in each, with these values replaced:
the database, Redis and mail settings from the block above; `PORT=3472`, `API_URL=http://127.0.0.1:3472`,
`GOTENBERG_URL=http://127.0.0.1:53470`; `FRONTEND_URL`, `APP_BASE_URL` and `E2E_BASE_URL` set to
`http://127.0.0.1:3470`; `PDF_BASE_URL=http://host.docker.internal:3470`. The two signing secrets and
`AI_PROVIDER_CONFIG_ENCRYPTION_KEY` take any random value (`openssl rand -hex 32`), the same in every terminal.

First terminal, the API:

```bash
node --import tsx prisma/operations/migrate-reset.ts && pnpm db:seed:profile minimal
cd apps/api && pnpm exec tsx src/main.ts
```

Second terminal, the web app. Under OrbStack the renderer reaches a server on the loopback address; on a Linux engine
it needs `--hostname 0.0.0.0`, which opens a sign-in without a password to the network.

```bash
cd apps/web && node scripts/run-next.ts dev --webpack --hostname 127.0.0.1 --port 3470
```

Third terminal, once both answer:

```bash
(cd scripts/tools/browser && npm ci --ignore-scripts --no-audit --no-fund)
export PATH="$PWD/scripts/tools/browser/node_modules/.bin:$PATH" && agent-browser install
curl --retry 60 --retry-delay 2 --retry-all-errors -sS -o /dev/null http://127.0.0.1:3470/
pnpm test:e2e && pnpm test:e2e-pdf
```

Before the first scenario the run opens and closes a blank page; a browser that cannot do this stops the run at once.

The speed check loads the read pages of the tester stand; the [load check](#load-check) names the pages and the last
result. The passwords are `PW_LEAD1` and `PW_HEAD` of the stand:

```bash
LEAD_PW=... HEAD_PW=... k6 run deploy/tester-kit/load/read-pages.ts
```

Last, the release images, and the cleanup:

```bash
pnpm images:build --no-push
docker rm -f wr-run-postgres wr-run-redis wr-run-mailpit wr-run-gotenberg
```

## CI

Checks run on the workstation; GitHub checks are not started. [ci.yml](../.github/workflows/ci.yml) stays as a
manual backup of the full runs ([ADR 0032](adr/0032-each-check-runs-in-one-place.md)).
GitLab defines only the optional manual `deploy-production` job.
`pnpm check:push` runs before every push (addresses of the new commits, their secret
scan, format and linters of the changed files); types and tests run in the full run.
The `coverage` job also runs the API integration
tests against runner-local services. Mutation tests and the standalone
`pnpm test:integration` run locally on demand with guarded reset and explicit
seed. See
[gitlab-ci.md](gitlab-ci.md) for the complete job-to-command table, tool
prerequisites and evidence paths. PDF export and deployment read-back stay
separate checks; a green CI run proves neither.

## Load check

`deploy/tester-kit/load/read-pages.ts` (k6) signs a Lead and a Head in through SAML once and then loads their
read pages (`/reporter/report`, `/head/dashboard`, `/reports`, `/reports/latest`, `/reports/trends`) from 20 virtual
users for 3 minutes against the tester stand. Measured 2026-10-06 on a shared laptop (OrbStack Kubernetes, load
average above 30): 43,897 requests at about 243 requests per second, p95 108 ms, 0 failed. It covers
read-only page loads only; it says nothing about saves, PDF export or a production-sized dataset.

## External first-production prerequisites

Local Helm rehearsals and repository tests prove only repository-owned readiness. The
following remain **BLOCKED** until an authorized external read-back exists:

- a real alert receiver, escalation owner, and tested end-to-end alert;
- encrypted backups in an independent failure domain, retention/access audit,
  and a scheduled restore drill with measured RPO/RTO;
- protected `main`, required checks, security settings, and deployment
  environments with approvals and concurrency;
- an immutable image digest with SBOM and signed provenance, promoted without
  rebuilding; and
- an immutable release record binding commit, image, migrations, approvals,
  deployment evidence, and rollback decision.

The `pgbackups` volume, the alert rules and Grafana dashboards under
`deploy/helm/weeklyreport/observability/`, and checked-in workflows are templates
or repository evidence only; none is a production PASS by itself. The
production Helm chart ships no monitoring stack, and the repository has no local
one.

Grafana scans two non-overlapping dashboard roots: operational and tRPC
dashboards appear in `WeeklyReport`, while product telemetry appears in
`Product KPIs`. `observability/alert-rules.yml` and `observability/grafana/**`
remain operator reference material; verify their labels and receivers against
the actual cluster before treating them as production monitoring.
Off-box encrypted backup remains **BLOCKED** until an operator supplies a
provider endpoint, repository identity, encryption key policy, retention policy,
and a scheduled restore read-back. This repository deliberately does not invent
those external inputs or claim a restic-style recovery PASS without them.

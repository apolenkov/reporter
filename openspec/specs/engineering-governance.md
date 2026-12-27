# WeeklyReport capability map: engineering governance

Product capabilities are listed in [README.md](README.md).

## Engineering governance

### Architecture and module boundaries

- [module-import-boundaries](./module-import-boundaries/spec.md) — Keeps API modules and web slices on facade entrypoints and the domain layer free of infrastructure imports.
- [auth-module-layering](./auth-module-layering/spec.md) — Keeps authentication ownership narrow and delegates period creation to the sanctioned lifecycle writer.
- [api-shutdown-coordination](./api-shutdown-coordination/spec.md) — Coordinates API termination, fatal-error handling, ordered resource draining, and one bounded exit outcome.
- [api-boot-failure-capture](./api-boot-failure-capture/spec.md) — Captures a pre-bootstrap failure with Sentry before the bounded telemetry drain, keeping exit code 1 on every path.
- [api-logger-transport](./api-logger-transport/spec.md) — Isolates AppLogger calls from standard-stream and OTel transport failures so a log call never throws into its caller.
- [queue-worker-architecture](./queue-worker-architecture/spec.md) — Standardizes BullMQ worker bases and gives queue job defaults one production source.
- [report-section-prisma-payload](./report-section-prisma-payload/spec.md) — Types report-section mapping and post-save reads from generated Prisma payloads without nullable drift.
- [role-type](./role-type/spec.md) — Keeps role vocabulary, database enum, labels, and membership guards on shared sources of truth.
- [web-model-type-boundary](./web-model-type-boundary/spec.md) — Types web presentation modules against real domain models rather than mock or retired modules.
- [web-shared-idioms](./web-shared-idioms/spec.md) — Centralizes shared card chrome, chevrons, date formatting, role routing, and report-shell URL state.

### Security and authorization

- [authorized-report-retrieval](./authorized-report-retrieval/spec.md) — The Lead Report Assistant validates one strict search plan and applies server-owned period and authorization boundaries before projection.
- [destructive-db-guard](./destructive-db-guard/spec.md) — Allows destructive developer flows only for exact loopback disposable database names with explicit per-run consent; production restore stays separate.
- [jwt-session-integrity](./jwt-session-integrity/spec.md) — Pins JWT verification algorithms, enforces secret strength, and documents stateless logout semantics.
- [prod-security-hardening](./prod-security-hardening/spec.md) — Enforces production CSP, immutable base-image digests, and safe dev-auth build defaults.
- [public-endpoint-resource-limits](./public-endpoint-resource-limits/spec.md) — Bounds unauthenticated API request rate and body size per public ingress surface.
- [repository-scope-guard](./repository-scope-guard/spec.md) — Repositories fail closed when a read attempts to cross the caller's authorized product-group scope.
- [repository-security-controls](./repository-security-controls/spec.md) — Keeps automated checks least-privileged, requires explicit ownership of sensitive repository paths, and preserves a tested private vulnerability-response path.
- [role-coverage-gate](./role-coverage-gate/spec.md) — Requires every tRPC procedure to use one of the canonical middleware builders by reference identity.
- [role-model-consistency](./role-model-consistency/spec.md) — Keeps route role declarations aligned with the API authorization gate.
- [section-save-payload-bounds](./section-save-payload-bounds/spec.md) — Applies the shared array-size bound to every client-supplied section-save collection.
- [session-endpoint-hardening](./session-endpoint-hardening/spec.md) — Protects logout and cache revalidation from cross-origin or unauthorized use and redirects only after confirmed logout.

### Observability, reliability, and performance

- [api-health-indicators](./api-health-indicators/spec.md) — Keeps readiness and liveness probes on supported Terminus APIs with stable dependency details and HTTP semantics.
- [client-error-policy](./client-error-policy/spec.md) — Routes query load failures through one exactly-once reporting seam with consistent retry and message behavior.
- [error-trace-correlation](./error-trace-correlation/spec.md) — Correlates request, browser, queue, worker, and redacted application logs with one trace context.
- [hot-path-query-performance](./hot-path-query-performance/spec.md) — Parallelizes independent reads, batches ownership and reconciliation, paginates archives, and removes write-on-read hot paths.
- [lead-assistant-provider-resilience](./lead-assistant-provider-resilience/spec.md) — Bounds assistant context and provider retries while returning deterministic recovery outcomes without automatic failover.
- [manual-publish-telemetry](./manual-publish-telemetry/spec.md) — Emits publish counters only after a successful manual transition and records the real prior state.
- [operational-logger-wiring](./operational-logger-wiring/spec.md) — Injects the shared operational logger into service providers as a required dependency.
- [period-scheduler-wiring](./period-scheduler-wiring/spec.md) — Makes scheduler composition executable, guards period transitions as compare-and-set and emits committed transition audit events.
- [period-range-integrity](./period-range-integrity/spec.md) — Period lookups, editable ranges, manual dates and deadlines stay consistent under concurrency and clock changes.
- [prod-trace-sampling](./prod-trace-sampling/spec.md) — Configures production OTLP export, parent-aware sampling, and loud untraced boot logging.
- [queue-reliability-monitoring](./queue-reliability-monitoring/spec.md) — Monitors DLQs, Redis memory, retention, and queue shutdown behavior.
- [scope-accessed-audit](./scope-accessed-audit/spec.md) — Audits legitimate cross-group weekly-report reads without changing returned data.
- [audit-target-coverage](./audit-target-coverage/spec.md) — Audited operations cover the intended event targets.
- [observability-metrics-coverage](./observability-metrics-coverage/spec.md) — Operational metrics use bounded names and cover the required runtime paths.
- [web-loading-performance](./web-loading-performance/spec.md) — Web loading behavior keeps critical surfaces responsive.
- [first-screen-from-server](./first-screen-from-server/spec.md) — Signed-in screens receive their main data in the server's first response; prefetching is pure acceleration that never breaks or changes the screen, and hydrated state belongs to its signed-in owner.

### Deployment and configuration

- [deploy-caddy-config](./deploy-caddy-config/spec.md) — Defines the production proxy security headers and API routing behavior.
- [deploy-kubernetes-chart](./deploy-kubernetes-chart/spec.md) — Defines the Helm chart for the Kubernetes deployment.
- [deploy-healthchecks](./deploy-healthchecks/spec.md) — Exercises real PgBouncer and API dependency paths rather than process-only liveness.
- [pdf-renderer-service](./pdf-renderer-service/spec.md) — Bounds the internal Gotenberg renderer: HTTP contract, readiness gating, credential transport, egress to the print origin, and deployment posture.
- [env-schema-coverage](./env-schema-coverage/spec.md) — Declares every consumed environment variable, removes silent defaults, and fails boot when mandatory production config is missing.
- [operations-local-readiness](./operations-local-readiness/spec.md) — Keeps repository-owned operations instructions executable and fails closed without external production read-back.
- [local-stand-provisioning](./local-stand-provisioning/spec.md) — Provisions the local stand atomically and preserves relationships during sequential replay.
- [redis-connection-config](./redis-connection-config/spec.md) — Routes all Redis consumers through one validated, fail-loud host and port builder.
- [sdlc-release-readiness](./sdlc-release-readiness/spec.md) — Separates evidence classes and keeps the first production point blocked until every external release, deployment, operation, and recovery control is proven.
- [web-api-url-config](./web-api-url-config/spec.md) — Resolves the web API base URL and tRPC response decoding through explicit fail-loud seams.
- [web-env-validation](./web-env-validation/spec.md) — Validates client environment values at build time and centralizes typed, inline-safe access.
- [deploy-config-integrity](./deploy-config-integrity/spec.md) — Deployment configuration remains complete, explicit, and internally consistent.
- [reset-script-redis-flush](./reset-script-redis-flush/spec.md) — Destructive Redis reset is restricted to the guarded logical database.
- [smtp-transport-security](./smtp-transport-security/spec.md) — SMTP transport configuration keeps delivery credentials and transport secure.

### Data integrity and schema

- [enum-state-hygiene](./enum-state-hygiene/spec.md) — Requires every persisted enum state to have a writer or be removed.
- [period-dual-state](./period-dual-state/spec.md) — Requires the canonical Report period state and companion lifecycle tuple to change atomically through sanctioned lifecycle writers.
- [prisma-unique-violation-guard](./prisma-unique-violation-guard/spec.md) — Centralizes constraint-aware Prisma unique-violation detection and proves it against the real adapter shape.
- [publish-compare-and-set](./publish-compare-and-set/spec.md) — Publishes through one guarded compare-and-set and builds snapshots from a fresh in-transaction read.
- [report-delete-integrity](./report-delete-integrity/spec.md) — Deletes only lifecycle-eligible reports through one atomic guard and preserves data when publication wins a race.
- [reopen-compare-and-set](./reopen-compare-and-set/spec.md) — Guards reopen and manual archive transitions against zero-row and concurrent-writer races.
- [schema-conventions](./schema-conventions/spec.md) — Standardizes Zod string-format validators and index coverage for foreign-key and cascade columns.
- [semantic-embedding-cache](./semantic-embedding-cache/spec.md) — Activates content-addressed embedding scopes only after complete, current-source preparation and race-safe verification.
- [seed-determinism](./seed-determinism/spec.md) — Keeps seed identifiers collision-free and covers the canonical item-status vocabulary.
- [archive-published-floor](./archive-published-floor/spec.md) — Archive transitions preserve the published-data floor.
- [fill-from-write-lock](./fill-from-write-lock/spec.md) — Fill operations preserve write-lock ownership and concurrency guarantees.
- [group-scope-isolation-gaps](./group-scope-isolation-gaps/spec.md) — Group-scoped reads and writes remain isolated at every repository boundary.
- [published-portfolio-snapshot](./published-portfolio-snapshot/spec.md) — Published portfolio content is frozen and recoverable as one snapshot.
- [portfolio-content-presence](./portfolio-content-presence/spec.md) — Portfolio navigation remains enabled for products with meaningful detailed content, including decisions, priorities, and attention text.
- [published-section-order-determinism](./published-section-order-determinism/spec.md) — Published section order is deterministic across reads and recovery.
- [report-record-ordering](./report-record-ordering/spec.md) — Report records retain deterministic ordering across lifecycle operations.

### Testing and verification

- [behavioral-ui-regression-gate](./behavioral-ui-regression-gate/spec.md) — Keeps human and model product review advisory rather than making it a second acceptance authority.
- [browser-regression-state-safety](./browser-regression-state-safety/spec.md) — Browser-regression setup stays bounded to the authorized disposable target.
- [demo-seed-datasets](./demo-seed-datasets/spec.md) — Provides deterministic small, middle, and huge datasets that exercise realistic roles, statuses, co-ownership, and reminders.
- [test-evidence-integrity](./test-evidence-integrity/spec.md) — Requires fail-hard disposable integration and explicit stock Vitest coverage thresholds in CI.
- [web-test-timer-discipline](./web-test-timer-discipline/spec.md) — Keeps web tests deterministic by using framework timers and query primitives instead of hand-rolled tick loops.
- [web-trpc-test-harness](./web-trpc-test-harness/spec.md) — Gives component and hook tests one shared tRPC proxy factory and cache-filter contract.
- [dependency-vulnerability-scanning](./dependency-vulnerability-scanning/spec.md) — Requires a recurring server-side dependency-vulnerability scan independent of push and branch-protection state.
- [dependency-integrity](./dependency-integrity/spec.md) — Installs and runs published dependency artifacts without repository-local rewrites of third-party package contents.
- [ui-crawl](./ui-crawl/spec.md) — The tester-kit crawler walks the running UI in quick and full modes and reports exercised controls, lifecycle states and unexplored coverage. `[roles: Shared]`
- [ui-crawl-evidence](./ui-crawl-evidence/spec.md) — Defines how the tester-kit crawler keeps diagnostic causes, confirmed screenshot and video references and response statistics honest in its report. `[roles: Shared]`
- [ui-crawl-request-ledger](./ui-crawl-request-ledger/spec.md) — Defines how the tester-kit crawler keeps reused XHR observations and its shared request ledger honest, so corrupt history and lock failures fail closed. `[roles: Shared]`
- [tester-kit-coverage](./tester-kit-coverage/spec.md) — The tester-kit proves its own coverage with guarded lifecycle fixtures, per-procedure success evidence and reset between runs. `[roles: Shared]`
- [api-test-adapter-fidelity](./api-test-adapter-fidelity/spec.md) — Keeps the in-memory feedback repository and the fake Redis faithful to the real adapters on the boundaries API tests exercise.
- [test-data-lifecycle](./test-data-lifecycle/spec.md) — Makes test fixtures clean up what they create, attempt every cleanup step and report cleanup failures without hiding the original one.

### Lint, tooling, and repository process

- [ci-merge-gate](./ci-merge-gate/spec.md) — Defines the GitLab CI lint/test gate for `main` and the acceptance evidence collected outside CI.
- [repository-quality](./repository-quality/spec.md) — GitHub checks, security workflows, contributor guidance and documentation.
- [public-repository-content](./public-repository-content/spec.md) — Public documentation, configuration and fixtures use portable examples and synthetic identities.
- [developer-ui-feedback-tooling](./developer-ui-feedback-tooling/spec.md) — Developer visual review uses one shared user-level onUI interface on canonical origins, with annotation closure tied to evidence. `[roles: Shared]`
- [repository-file-accountability](./repository-file-accountability/spec.md) — Requires a complete one-off file disposition and a residue-free worktree without tracking campaign tooling.
- [git-hook-installation](./git-hook-installation/spec.md) — Keeps prepare-time Git hook installation owned by the permanent checkout so disposable linked worktrees cannot redirect shared hooks.
- [surface-token-integrity](./surface-token-integrity/spec.md) — Prevents report UI from referencing undefined surface tokens.
- [web-status-color-tokens](./web-status-color-tokens/spec.md) — Keeps the web status-token set complete, named, and free of hex fallbacks or unrelated color domains.
- [admin-action-log-details](./admin-action-log-details/spec.md) — Admin action logs retain the structured details needed for diagnosis.
- [admin-entity-write-integrity](./admin-entity-write-integrity/spec.md) — Admin entity writes enforce their current invariants atomically.
- [admin-user-identity-integrity](./admin-user-identity-integrity/spec.md) — Defines how Admin user writes keep identity, publisher and reviewer history, activity assignments and the last administrator intact.
- [admin-assignment-group-integrity](./admin-assignment-group-integrity/spec.md) — Defines how Admin writes keep project-activity group moves, report assignments, the last active reporting group and product ownership consistent.
- [lead-form-draft-module](./lead-form-draft-module/spec.md) — Lead draft composition stays within the canonical module boundary.
- [lead-section-draft-payload](./lead-section-draft-payload/spec.md) — Lead draft payloads remain bounded and contract-valid.
- [period-fill-from-ui](./period-fill-from-ui/spec.md) — Period fill actions use the sanctioned current write path.
- [rate-limit-store-readiness](./rate-limit-store-readiness/spec.md) — Rate limiting fails closed and reports readiness honestly.
- [record-comment-save-coordination](./record-comment-save-coordination/spec.md) — Record comments save against the correct concurrent record version.
- [reminder-policy-timezone-validation](./reminder-policy-timezone-validation/spec.md) — Reminder policies validate timezone and schedule inputs before persistence.
- [report-item-display-integrity](./report-item-display-integrity/spec.md) — Report item display preserves identity, scope, and ordering.
- [search-contract-precision](./search-contract-precision/spec.md) — Search contracts constrain fields, scope, and result destinations.
- [session-hydration-error-scoping](./session-hydration-error-scoping/spec.md) — Session hydration errors stay scoped to the affected surface.

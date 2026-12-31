# Reporter demo on Railway

Use a dedicated environment with IPv4 private networking. Connect two services
to the same revision at repository root. Set their Railway Config File paths
to `/deploy/railway/railway.api.json` and `/deploy/railway/railway.web.json`.
Keep image start commands. Reserve HTTPS for Web only. Next proxies API routes
including SAML and health. Keep databases and API private.

## Check dependencies before deploying

- Managed Postgres must support creating the `vector` extension (pgvector).
  Reference its private PostgreSQL URI as API `DATABASE_URL`.
- API reads `REDIS_HOST`, `REDIS_PORT`, `REDIS_DB` and `REDIS_MAXMEMORY_BYTES`
  (match the actual positive memory cap). Use a dedicated DB and no eviction.
  The client has no password or TLS support. For authenticated managed Redis
  use an isolated private proxy that handles upstream authentication and TLS.
  Point API at the proxy. Keep managed authentication enabled.
- Production also requires a SAML IdP and SMTP. Use synthetic identities and
  a private mail sink without onward delivery. PDF export needs Gotenberg.

## Prepare Postgres before starting API

Neither runner migrates or seeds. Run a separate one-shot job on the private
network with the same revision and only `DATABASE_URL`. Build its image with
`docker build -f Dockerfile.api --target migrator -t reporter-migrator .`.
Its default command runs Prisma migrate deploy. Require success before each
API rollout. The API runner deliberately excludes the Prisma CLI.

For initial demo data, **before the first remote migration**, use a fresh,
exclusive local `weeklyreport_e2e` on loopback with pgvector and the pinned
workspace dependencies. Verify the masked target per [database rules](agent-rules.md).
Use a clean test environment with local `DATABASE_URL`, no provider credentials
and `E2E_AI_PROVIDER_API_KEY` unset. The demo writer is destructive.

```sh
pnpm exec prisma generate
pnpm exec prisma migrate deploy
NODE_ENV=test PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' pnpm db:seed:profile demo
```

Stop on any failure. Review the validated synthetic dataset for unintended
data, credentials and sessions. Transfer only the clean database directly
to an empty demo database using pg_dump and pg_restore with ownership and
ACLs omitted. Include migration history. Run the migration job above, then
map demo IdP accounts to seeded users. Never run the seed on Railway.

## API runtime

- Keep image `NODE_ENV=production`. Set `API_HOST=0.0.0.0`, `PORT=3001`,
  `LOG_LEVEL` and `HEAP_HEALTH_THRESHOLD_BYTES` (about 75% of memory limit).
- Set `DB_POOL_MAX`, `DB_POOL_IDLE_TIMEOUT_MS`, `DB_POOL_CONNECTION_TIMEOUT_MS`
  within the database connection budget.
- Use the public Web HTTPS origin for `FRONTEND_URL` and `APP_BASE_URL`.
  Set `AUTH_DEV_MODE=false`, `KEYCLOAK_SAML_CALLBACK_URL` (Web origin plus
  `/auth/saml/callback`), `KEYCLOAK_SAML_ENTRY_POINT`, `KEYCLOAK_SAML_ISSUER`
  and `KEYCLOAK_SAML_CERT`. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`.
- Set `PDF_BASE_URL` to the Web origin reachable from the renderer,
  `GOTENBERG_URL` to its private endpoint and `PDF_OUTPUT_DIR=/app/data/pdfs`
  (ephemeral). Supply independent `AUTH_JWT_SECRET` and `PDF_EXPORT_JWT_SECRET`
  (at least 32 characters each) and `AI_PROVIDER_CONFIG_ENCRYPTION_KEY`
  (32 bytes as hex) through private runtime configuration only.
- Set `OTEL_SDK_DISABLED=true`, `OTEL_TRACES_SAMPLER_ARG=0` and
  `OTEL_SERVICE_VERSION` to the release identifier.
- Keep `REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED=false`. The API still validates
  these settings. Use a restricted HTTPS allowlist and the limits from
  [Helm example](../deploy/helm/weeklyreport/values.production.example.yaml).

```text
AI_PROVIDER_CONFIG_KEY_VERSION
AI_PROVIDER_ALLOWED_ORIGINS
REPORT_ASSISTANT_INPUT_VERSION
REPORT_ASSISTANT_SIMILARITY_THRESHOLD
REPORT_ASSISTANT_CANDIDATE_LIMIT
REPORT_ASSISTANT_READ_THROUGH_LIMIT
REPORT_ASSISTANT_EXHAUSTIVE_LIMIT
REPORT_ASSISTANT_CONTEXT_TOKEN_BUDGET
REPORT_ASSISTANT_PROVIDER_TIMEOUT_MS
REPORT_ASSISTANT_PLANNER_MAX_TOKENS
REPORT_ASSISTANT_ANSWER_MAX_TOKENS
REPORT_ASSISTANT_EMBEDDING_BATCH_SIZE
REPORT_ASSISTANT_EMBEDDING_TOKEN_BUDGET
```

## Web and smoke test

Set `HOSTNAME=0.0.0.0`, `PORT=3000` and the same `FRONTEND_URL`. Both servers
read `PORT`. These choices also match the fixed Docker healthchecks.
Set `API_URL` to the private HTTP API origin on port 3001 without trailing
slash at build and runtime. Rebuild when it changes. Required build variables
also include `NEXT_PUBLIC_APP_VERSION` (release identifier),
`NEXT_PUBLIC_CLIENT_LOG_FORWARDING=false`, `NEXT_PUBLIC_WEB_VITALS=false`,
`NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED=false` and
`NEXT_PUBLIC_PRODUCT_FEEDBACK_INBOX_ROLES=admin`. Keep dev auth flags off.

Require HTTP 200 on API `/health/ready` and Web `/`. Check `/health/ready`
through Web too, sign in with a demo account and open a seeded report.
Check `/health/pdf-renderer` separately before recording PDF export.

# Environment and variables

Part of [Developer onboarding](onboarding.md).

## 4. Environment and variables

### Local configuration

- **The root `.env`** configures both services for local development. The package scripts of
  the API and Web load it explicitly. The sample is `.env.example`; copy it
  into `.env`.
- **`apps/web/.env*` is not required** for a normal run. Do not create a
  second source of values without a separate reason: a shell variable that is
  already exported has priority over the root file.

The browser can only see `NEXT_PUBLIC_*` variables available to the web process. For example,
`NEXT_PUBLIC_SENTRY_DSN` must be in the web environment for error correlation
with traces to work (see section 6). In production it is compiled into the Web
image, so changing it needs a new build.

The local dependencies (Postgres with pgvector, Redis, Mailpit, Gotenberg) run
in OrbStack Kubernetes, in namespace `wr-dev`. `pnpm deps:up` applies
`deploy/local-dev/deps.yaml`, `pnpm deps:down` stops the pods but does not
touch the data volumes. **Deleting the namespace removes its data.** Only for a full reset, verify the `orbstack` context before running `kubectl delete namespace wr-dev`.
OrbStack publishes the services on localhost: Postgres `5432`, Redis `6379`,
Mailpit SMTP `1025` and UI `8025`, Gotenberg `3010`. The renderer opens the
print page through the `host.internal` alias, so `.env` carries
`PDF_BASE_URL=http://host.internal:3000`, while
`GOTENBERG_URL=http://localhost:3010`.

Moving from the old Docker Compose: the ports above must be free. Stop the old
containers `weeklyreport-postgres-1`, `-redis-1`, `-mailpit-1`,
`-gotenberg-1` (`docker stop`, not `down -v`), then run `pnpm deps:up` and
repeat the [guarded bootstrap](onboarding-database.md#5-database). The new database uses synthetic data. The old volume is not imported. The `.env` sample is updated
(`PDF_BASE_URL`, `GOTENBERG_URL`, `OTEL_SDK_DISABLED=true`); move these lines
into your `.env`.

Authentication locally:

- `AUTH_DEV_MODE=true` turns on the dev sign-in through `/auth/dev-login`.
- `NEXT_PUBLIC_AUTH_STUB=true` enables the local sign-in role picker.
- `NEXT_PUBLIC_DEV_ROLE_SWITCHER=true` shows the role switcher in the UI.
- In production the api does not start with `AUTH_DEV_MODE` or
  `AUTH_DEV_MODE_ALLOW_TEST` (see
  `apps/api/src/lib/dev-auth-fence/dev-auth-fence.ts`), and the web app ignores
  the `NEXT_PUBLIC_*` flags above. Only Keycloak SAML works there.

Run `pnpm demo:feedback` for a [local feedback demo](feedback-demo.md)
with the authenticated adapter on port 4747. For that demo, use `pnpm demo:feedback mcp` in a second terminal. Stop the demo before starting the regular server.

To test feedback with role switching on the usual API port (3002), run:

```bash
pnpm dev:feedback
```

The command turns on the dev-only Agentation panel and the switcher in the top
menu. Through it you can sign in as any seeded Lead, Head, Admin or Viewer and
choose `Wipe + reseed` for the minimal, demo, full or stress profiles. The
reset stays available only for the exact disposable database that the
destructive guard accepts; prepare the first database with the standard
command from the next section.

Agentation sends sessions, annotations, statuses and threads to the
same-origin WeeklyReport backend; PostgreSQL stays the source of truth. The
standard `agentation-mcp` `1.3.2` runs only as an MCP client of this adapter
API, without its own HTTP server and without a local SQLite:

```bash
pnpm agentation:mcp
```

For the regular server this starts
`agentation-mcp server --mcp-only --http-url http://127.0.0.1:3002/api/v1/agentation`.
Browser UI authentication uses the current WeeklyReport
session cookie; MCP does not receive this cookie automatically. For agent
access, the adapter must accept a separate agent credential from the
`AGENTATION_API_KEY` variable passed through the local environment. The
adapter accepts this key only from a loopback connection; a matching key from
a remote address is refused. Do not write the key value itself into the
repository, shell history, the agent configuration or the documentation. Until
the key is configured, you can use the MCP command only to check the local integration,
not for production.

# Database

Part of [Developer onboarding](onboarding.md).

## 5. Database

Ordinary databases are not considered disposable. A reset and a recreate are
allowed only for the exact loopback database that the destructive guard
accepts.

Normal local development from `.env.example` deliberately uses
`weeklyreport_e2e`: it is the default disposable database. The guard also recognizes isolated test lanes. Use only the targets authorized in [Database safety](agent-rules.md#database-safety). After starting the local Postgres and Redis, run:

```bash
PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only' \
  pnpm db:bootstrap:local demo
```

The command checks that `DATABASE_URL` and `E2E_DATABASE_URL` point to one
exact loopback database, then creates it, applies migrations and
loads the chosen profile. Each step re-checks the guard and the consent; after
the first error the next steps do not start.

A repeated `pnpm db:seed:profile full` keeps the existing state of the AI
providers and prompts. If the provider control record is missing, the seed creates it with the provider disabled. `Wipe + reseed` first runs
`prisma migrate reset`, so it also deletes this state before loading the
chosen profile.

By default the assistant is off in dev/e2e: the seed does not create a
provider configuration. You can turn it on with the opt-in step
`prisma/seed-ai-provider.ts`, which `db:seed:profile` runs after the writers
of any profile: if `E2E_AI_PROVIDER_API_KEY` is set in the uncommitted
environment, the step creates one active provider revision with the key
encrypted by the standard `AesGcmCredentialCodec`
(`AI_PROVIDER_CONFIG_ENCRYPTION_KEY` / `AI_PROVIDER_CONFIG_KEY_VERSION`) and
turns on `AiProviderControl`. Then `E2E_AI_PROVIDER_BASE_URL` (the origin must
be in `AI_PROVIDER_ALLOWED_ORIGINS`), `E2E_AI_PROVIDER_MODEL`,
`E2E_AI_PROVIDER_EMBEDDING_MODEL` and
`E2E_AI_PROVIDER_EMBEDDING_DIMENSIONS` are also required. Without the key the
step finishes without records, and the assistant stays off. For real answers
the API environment additionally needs
`REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED=true`. The key value is never
committed anywhere; the log shows only a masked suffix.

- The schema — `prisma/schema.prisma` and the models in `prisma/models/`.
  After the init, any change is made as a separate forward-only additive
  Prisma migration and applied through `prisma migrate deploy`; the init and
  the migration history must stay in sync. DB-native invariants that Prisma
  cannot express are added to the matching migration and fixed by an OpenSpec
  contract.
- Bootstrap profiles: `minimal`, `demo` (the current product set), `full` and
  `stress` (a data-volume check). The internal seed layers stay details of
  the implementation.
- The single public entry point is
  `prisma/seeds/profiles/seed-profile-validate/seed-profile.ts`; the internal
  writers stay separate.
- The protection of operations on the disposable database —
  `prisma/guards/destructive-guard.ts`: the exact guard accepts only loopback
  and the exact databases `weeklyreport_e2e` or
  `weeklyreport_e2e_lane_[a-o]_test`, without query/fragment, encoded or extra
  path segments. Each operation needs its own
  `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only'`;
  `ALLOW_PROD_DESTRUCTIVE` does not bypass this guard.
- Local operations on the disposable test database use this same exact guard.
  The production restore stays a separate entry point: it does not use this
  consent and requires its own
  `RESTORE_CONSENT='restore the target database'` in addition to the exact
  target and the production flag.
- Redis requires an explicit `REDIS_DB`: normal development uses logical DB 0,
  and disposable test operations use the DB assigned to the database: 15 for
  `weeklyreport_e2e`, 1 and 2 for the two provisioned lanes (`weeklyreport_e2e_lane_a_test` and `weeklyreport_e2e_lane_b_test`, respectively). The mapping extends to 12 for lane l, but does not authorize use of other lanes. A cleanup first runs `SELECT <DB>` and only then
  `FLUSHDB`; DB 0, 13, 14 and foreign DBs are never flushed.

The detailed rules are in the **Database safety** section of
[`agent-rules.md`](agent-rules.md#database-safety).

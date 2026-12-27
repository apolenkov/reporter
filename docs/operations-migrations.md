# Migrations

Part of [Operations runbook](operations.md).

## Migrations

The API pod's `migrate` initContainer runs `prisma migrate deploy` before the
API starts, applying only pending migrations. It never resets. A failed
migration blocks API startup; inspect `kubectl -n <ns> logs deployment/api -c migrate`
and follow [failed migration recovery](kubernetes.md#rollback-and-failed-migrations).

The repository has a canonical init migration followed by forward-only additive
migrations synchronized with the Prisma schema. Never rewrite applied migration
history or fold a new production change back into init. Add a new timestamped
migration, verify it against an exact disposable target, and deploy it with
`prisma migrate deploy`.
Validate every schema rewrite by recreating only an exact disposable target
listed in `AGENTS.md`, section **Database safety**.
`prisma/guards/destructive-guard.ts` must accept the resolved target before any
destructive command. Product or shared databases are never reset; leave
`ALLOW_PROD_DESTRUCTIVE` unset.

### PDF artifact generation protocol

PDF artifact files are generation-scoped: workers publish
`${jobId}-g${generation}.pdf`, the public URL stays `/pdfs/{jobId}.pdf`, and
the download resolves the completed row's recorded generation — never a
legacy un-suffixed name. No production database exists yet, so there are no
pre-protocol artifacts to migrate. Once the api is running, ordinary rollback
is unsafe — a completed artifact may exist only as
`${jobId}-g${generation}.pdf`, which an older reader cannot resolve — so
recovery is forward-only: fix forward and preserve every durable row,
artifact, and queue entry.

### Before deploying the migrations that tighten stored data

Run these on the real target database (read-only queries, the owner runs them)
before applying any of these migrations:
`20261007003500_user_email_case_insensitive`,
`20261007120000_semantic_embedding_nonzero_vector`,
`20261012110000_report_autoarchive_flag_check`,
`20261012163000_reviewer_history_delete_restrict` or
`20261013020000_reopen_reviewer_history_delete_restrict`. Also run them before
deploying the API that enforces the key format. Take the pre-deploy dump first
([Manual and pre-deploy backup](operations-backups.md#manual-and-pre-deploy-backup)).

1. **Email duplicates.** The first migration fails loudly on any case-only
   duplicate; the result must be empty. Otherwise resolve the listed users as
   an operator decision (no automatic merge) and repeat.

   ```sql
   SELECT lower(btrim("email")) AS email_key, count(*) AS users, array_agg("id") AS user_ids
   FROM "User"
   GROUP BY 1
   HAVING count(*) > 1;
   ```

2. **Zero vectors.** The second migration deletes these cache rows; the
   read-through path rebuilds them. A non-zero count is acceptable only if the
   owner confirms the rebuild cost.

   ```sql
   SELECT count(*) AS zero_norm_rows
   FROM "SemanticEmbedding"
   WHERE vector_norm("vector") = 0;
   ```

3. **Auto-archived reports.** The third migration rejects reports marked as
   auto-archived without being archived; the result must be empty. Otherwise
   resolve the listed reports as an operator decision and repeat.

   ```sql
   SELECT "id" FROM "Report" WHERE "autoArchived" AND NOT "archived";
   ```

4. **Reviewer history.** The fourth migration replaces the three reviewer-user
   foreign keys with `ON DELETE RESTRICT` in one transaction, without deleting
   data. The fifth migration sets `ReopenRequest.reviewedById` to
   `ON DELETE RESTRICT ON UPDATE CASCADE`, preserving the live reviewer as the
   author of the decision. Existing `NULL` authors on legacy requests remain
   unchanged. A user with any live acknowledgement, verdict, comment or reopen
   decision must be deactivated instead of deleted. Existing validated foreign
   keys already prevent orphaned references; no cleanup or backfill is required
   before either replacement.

5. **Rollback of the first three schema changes.** Undo each applied migration separately,
   only when its schema change must be undone. Deleted cache rows are not
   restored; they rebuild on demand.

   ```sql
   DROP INDEX IF EXISTS "User_email_lower_key";
   ALTER TABLE "SemanticEmbedding" DROP CONSTRAINT IF EXISTS "SemanticEmbedding_vector_nonzero_check";
   ALTER TABLE "Report" DROP CONSTRAINT IF EXISTS "Report_auto_archived_state_check";
   ```

   Prisma migration history still lists the applied migrations after this;
   reconcile it only through the explicitly authorized recovery path, otherwise
   fix forward with a new migration. Do not undo the fourth or fifth reviewer
   migration or restore reviewer-user delete cascades: that would permit
   deletion of retained history and violate the owner policy. Recover either
   migration by fixing forward; any reversal requires a new owner decision.

6. **Key format, without printing the value.** For every environment, the
   `AI_PROVIDER_CONFIG_ENCRYPTION_KEY` must be 64 hex characters or canonical
   padded base64 of 32 bytes, otherwise boot fails closed. The value is passed
   through the environment and only `OK`/`INVALID` is printed:

   ```sh
   AI_KEY="$(kubectl -n <ns> get secret <secret> \
     -o jsonpath='{.data.AI_PROVIDER_CONFIG_ENCRYPTION_KEY}' | base64 -d)" \
   node --import tsx -e '
     import("./apps/api/src/lib/ai-provider-key-material.ts").then(({ parseAiProviderKeyMaterial }) => {
       try { parseAiProviderKeyMaterial(process.env.AI_KEY ?? ""); console.log("OK"); }
       catch { console.log("INVALID"); process.exitCode = 1; }
     });'
   ```

   Do not rotate or replace the key to fix the format while encrypted provider
   credentials are retained (see [Rotating secrets](operations.md#rotating-secrets)); fix only
   the encoding of the same bytes.

### Agentation feedback operations

WeeklyReport uses `agentation@3.1.2` for the authenticated development/
non-production toolbar and `agentation-mcp@1.3.2` for agent access. Both use
the WeeklyReport adapter and PostgreSQL feedback store; the stock Agentation
HTTP server and stock SQLite/memory store are not a product persistence path.
MCP must run as:

```sh
pnpm agentation:mcp
# agentation-mcp server --mcp-only --http-url \
#   http://127.0.0.1:3002/api/v1/agentation
```

Browser calls are authenticated by the WeeklyReport session cookie. MCP does
not inherit that cookie, so an adapter-side agent credential is required
through `AGENTATION_API_KEY` supplied by the local environment. Never place the
key value in Git, logs, shell history, or this runbook. The adapter accepts the
key only from a loopback socket and rejects matching remote requests. Keep
`PRODUCT_FEEDBACK_ENABLED` and `NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED` false in
production; missing or unsafe configuration must disable the toolbar, inbox,
mutations, and SSE rather than falling back to SQLite.

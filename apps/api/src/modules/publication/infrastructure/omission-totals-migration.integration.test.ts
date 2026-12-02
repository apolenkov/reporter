import { readFileSync } from "node:fs";

import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { assertE2eRuntimeDestructiveTarget } from "../../../../../../prisma/guards/_destructive-guard.js";
import { requireEnv } from "../../../lib/env.js";

const databaseUrl = requireEnv(process.env, "E2E_DATABASE_URL");
assertE2eRuntimeDestructiveTarget(
  "omission-migration-integration-test",
  databaseUrl,
);

const migration = readFileSync(
  new URL(
    "../../../../../../prisma/migrations/20261202100000_normalize_published_omission_totals/migration.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("published omission totals forward migration (integration)", () => {
  const client = new pg.Client({ connectionString: databaseUrl });

  beforeAll(async () => {
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it("normalizes both legacy mixed pairs and rejects mixed totals", async () => {
    await client.query(`
      CREATE TEMP TABLE "Risk" (
        "impact" text NOT NULL,
        "mitigation" text NOT NULL
      );
      CREATE TEMP TABLE "Decision" ("impact" text NOT NULL);
      CREATE TEMP TABLE "PublishedSectionScope" (
        "id" integer PRIMARY KEY,
        "omittedRisks" integer,
        "omittedDecisions" integer,
        CONSTRAINT "PublishedSectionScope_omission_totals_check"
          CHECK (
            ("omittedRisks" IS NULL AND "omittedDecisions" IS NULL)
            OR ("omittedRisks" >= 0 AND "omittedDecisions" >= 0)
          )
      );
      INSERT INTO "PublishedSectionScope" VALUES
        (1, NULL, 7),
        (2, 4, NULL),
        (3, 2, 5),
        (4, NULL, NULL),
        (5, 0, 0);
    `);

    await client.query(migration);

    const normalized = await client.query<{ count: string }>(`
      SELECT count(*)::text AS count
      FROM "PublishedSectionScope"
      WHERE "id" IN (1, 2)
        AND "omittedRisks" IS NULL
        AND "omittedDecisions" IS NULL
    `);
    expect(Number(normalized.rows[0]?.count)).toBe(2);

    const preserved = await client.query(`
      SELECT "id", "omittedRisks", "omittedDecisions"
      FROM "PublishedSectionScope"
      ORDER BY "id"
    `);
    expect(preserved.rows).toEqual([
      { id: 1, omittedRisks: null, omittedDecisions: null },
      { id: 2, omittedRisks: null, omittedDecisions: null },
      { id: 3, omittedRisks: 2, omittedDecisions: 5 },
      { id: 4, omittedRisks: null, omittedDecisions: null },
      { id: 5, omittedRisks: 0, omittedDecisions: 0 },
    ]);

    await expect(
      client.query(`INSERT INTO "PublishedSectionScope" VALUES (6, NULL, 1)`),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });
    await expect(
      client.query(`INSERT INTO "PublishedSectionScope" VALUES (7, 1, NULL)`),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });
  });
});

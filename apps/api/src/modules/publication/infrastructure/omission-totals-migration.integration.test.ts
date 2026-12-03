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

const previousMigration = readFileSync(
  new URL(
    "../../../../../../prisma/migrations/20261110090000_incomplete_record_drafts/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
const historicalConstraint =
  /ADD CONSTRAINT "(?<name>[^"]+)"\s+CHECK\s+(?<expression>\([\s\S]*?\n\x20{2}\));/u.exec(
    previousMigration,
  );
const historicalConstraintName = historicalConstraint?.groups?.name;
const historicalConstraintExpression = historicalConstraint?.groups?.expression;
if (!historicalConstraintName || !historicalConstraintExpression) {
  throw new Error(
    "Could not read the historical omission CHECK from its migration.",
  );
}
if (
  historicalConstraintName !== "PublishedSectionScope_omission_totals_check"
) {
  throw new Error(
    "The historical migration's omission CHECK name changed unexpectedly.",
  );
}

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
    await client.query("SET search_path = pg_temp, public");
  });

  afterAll(async () => {
    await client.end();
  });

  it("normalizes both legacy mixed pairs and rejects mixed totals", async () => {
    await client.query(`
      CREATE TEMP TABLE "PublishedSectionScope" (
        LIKE public."PublishedSectionScope" INCLUDING ALL
      );
    `);

    const resolution = await client.query<{ isTemporary: boolean }>(`
      SELECT
        to_regclass('"PublishedSectionScope"')
          = to_regclass('pg_temp."PublishedSectionScope"') AS "isTemporary"
    `);
    expect(resolution.rows[0]?.isTemporary).toBe(true);

    await client.query(`
      ALTER TABLE "PublishedSectionScope"
        DROP CONSTRAINT "${historicalConstraintName}",
        ADD CONSTRAINT "${historicalConstraintName}"
          CHECK ${historicalConstraintExpression};
      INSERT INTO pg_temp."PublishedSectionScope" (
        "reportId", "reportSectionId", "authorId", "groupId",
        "omittedRisks", "omittedDecisions"
      ) VALUES
        ('migration-report', 'section-1', 'author', 'group', NULL, 7),
        ('migration-report', 'section-2', 'author', 'group', 4, NULL),
        ('migration-report', 'section-3', 'author', 'group', 2, 5),
        ('migration-report', 'section-4', 'author', 'group', NULL, NULL),
        ('migration-report', 'section-5', 'author', 'group', 0, 0);
    `);

    await client.query(migration);

    const normalized = await client.query<{ count: string }>(`
      SELECT count(*)::text AS count
      FROM "PublishedSectionScope"
      WHERE "reportId" = 'migration-report'
        AND "reportSectionId" IN ('section-1', 'section-2')
        AND "omittedRisks" IS NULL
        AND "omittedDecisions" IS NULL
    `);
    expect(Number(normalized.rows[0]?.count)).toBe(2);

    const preserved = await client.query(`
      SELECT
        "reportSectionId" AS id,
        "omittedRisks",
        "omittedDecisions"
      FROM "PublishedSectionScope"
      WHERE "reportId" = 'migration-report'
      ORDER BY "id"
    `);
    expect(preserved.rows).toEqual([
      { id: "section-1", omittedRisks: null, omittedDecisions: null },
      { id: "section-2", omittedRisks: null, omittedDecisions: null },
      { id: "section-3", omittedRisks: 2, omittedDecisions: 5 },
      { id: "section-4", omittedRisks: null, omittedDecisions: null },
      { id: "section-5", omittedRisks: 0, omittedDecisions: 0 },
    ]);

    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-6', 'author', 'group', NULL, 1)
      `),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });
    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-7', 'author', 'group', 1, NULL)
      `),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });

    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-8', 'author', 'group', 0, 3)
      `),
    ).resolves.toMatchObject({ rowCount: 1 });
    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-11', 'author', 'group', 3, 0)
      `),
    ).resolves.toMatchObject({ rowCount: 1 });
    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-9', 'author', 'group', -1, 0)
      `),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });
    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-10', 'author', 'group', 0, -1)
      `),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });
    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-12', 'author', 'group', -1, NULL)
      `),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });
    await expect(
      client.query(`
        INSERT INTO "PublishedSectionScope" (
          "reportId", "reportSectionId", "authorId", "groupId",
          "omittedRisks", "omittedDecisions"
        ) VALUES ('migration-report', 'section-13', 'author', 'group', NULL, -1)
      `),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "PublishedSectionScope_omission_totals_check",
    });
  });
});

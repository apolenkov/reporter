-- Convert identities and assignments atomically, including the collision checks.
BEGIN;
DO $conversion$
BEGIN
  LOCK TABLE "User" IN SHARE MODE;
  LOCK TABLE "Project", "GroupProduct", "ProjectActivity", "ProjectActivityLead",
    "ProjectActivityProduct", "ReportSection", "ActivityStatus", "ProjectStatus",
    "StageAssignment", "StageStatus", "Item", "Risk", "Decision" IN ACCESS EXCLUSIVE MODE;

  IF EXISTS (SELECT id FROM "Project" INTERSECT SELECT id FROM "ProjectActivity") THEN
    RAISE EXCEPTION 'Conflicting report object identifiers' USING ERRCODE = 'P1001';
  END IF;
  IF EXISTS (SELECT id FROM "ProjectStatus" INTERSECT SELECT id FROM "ActivityStatus") THEN
    RAISE EXCEPTION 'Conflicting weekly contribution identifiers' USING ERRCODE = 'P1002';
  END IF;

  CREATE TEMP TABLE expected_objects ON COMMIT DROP AS
  SELECT p.id, p.name, p.archived, p."createdAt", p."updatedAt", g."groupId",
         ARRAY[]::text[] AS "jiraAccounts"
  FROM "Project" p LEFT JOIN "GroupProduct" g ON g."productId" = p.id
  UNION ALL
  SELECT id, name, archived, "createdAt", "updatedAt", "groupId", coalesce("jiraAccounts", '{}')
  FROM "ProjectActivity";

  CREATE TEMP TABLE expected_leads ON COMMIT DROP AS
  SELECT id AS "projectId", "leadId", CURRENT_TIMESTAMP::timestamp(3) AS "createdAt" FROM "Project"
  UNION ALL
  SELECT "activityId", "leadId", "createdAt" FROM "ProjectActivityLead";

  -- Stage assignments can intentionally cross groups. Only the explicit
  -- catalogue lead edges need the same role and group checks as admin writes.
  IF EXISTS (
    SELECT FROM expected_leads l JOIN expected_objects o ON o.id = l."projectId"
    JOIN "User" u ON u.id = l."leadId"
    WHERE u.role <> 'lead'
       OR (o."groupId" IS NOT NULL AND o."groupId" IS DISTINCT FROM u."reportingGroupId")
  ) THEN
    RAISE EXCEPTION 'Incompatible report lead role or group' USING ERRCODE = 'P1003';
  END IF;

  CREATE TEMP TABLE expected_statuses ON COMMIT DROP AS
  SELECT id, "reportSectionId", "projectId", status, "createdAt", "updatedAt",
         NULL::text AS "titleOverride", NULL::text AS note FROM "ProjectStatus"
  UNION ALL
  SELECT id, "reportSectionId", "activityId", status, "createdAt", "updatedAt",
         "titleOverride", note FROM "ActivityStatus";

  ALTER TABLE "Project"
    ADD COLUMN "groupId" text REFERENCES "ReportingGroup"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    ADD COLUMN "jiraAccounts" text[] NOT NULL DEFAULT '{}',
    ALTER COLUMN "leadId" DROP NOT NULL;
  CREATE INDEX "Project_groupId_idx" ON "Project" ("groupId");
  UPDATE "Project" p SET "groupId" = g."groupId"
  FROM "GroupProduct" g WHERE g."productId" = p.id;
  INSERT INTO "Project" (id, name, archived, "createdAt", "updatedAt", "groupId", "jiraAccounts")
  SELECT id, name, archived, "createdAt", "updatedAt", "groupId", coalesce("jiraAccounts", '{}')
  FROM "ProjectActivity";

  CREATE TABLE "ProjectLead" (
    "projectId" text NOT NULL REFERENCES "Project"(id) ON UPDATE CASCADE ON DELETE CASCADE,
    "leadId" text NOT NULL REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("projectId", "leadId")
  );
  CREATE INDEX "ProjectLead_leadId_idx" ON "ProjectLead" ("leadId");
  INSERT INTO "ProjectLead" ("projectId", "leadId", "createdAt") SELECT * FROM expected_leads;

  ALTER TABLE "StageAssignment" DROP CONSTRAINT "StageAssignment_userId_fkey",
    ADD CONSTRAINT "StageAssignment_userId_fkey" FOREIGN KEY ("userId")
    REFERENCES "User"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

  -- Links are labels only. Both endpoints retire with their object.
  ALTER TABLE "ProjectActivityProduct" RENAME TO "ReportObjectLink";
  ALTER TABLE "ReportObjectLink" RENAME COLUMN "activityId" TO "sourceId";
  ALTER TABLE "ReportObjectLink" RENAME COLUMN "productId" TO "targetId";
  ALTER TABLE "ReportObjectLink" RENAME CONSTRAINT "ProjectActivityProduct_pkey" TO "ReportObjectLink_pkey";
  ALTER INDEX "ProjectActivityProduct_activityId_productId_key" RENAME TO "ReportObjectLink_sourceId_targetId_key";
  ALTER INDEX "ProjectActivityProduct_productId_idx" RENAME TO "ReportObjectLink_targetId_idx";
  ALTER TABLE "ReportObjectLink"
    DROP CONSTRAINT "ProjectActivityProduct_activityId_fkey",
    DROP CONSTRAINT "ProjectActivityProduct_productId_fkey",
    ADD CONSTRAINT "ReportObjectLink_sourceId_fkey" FOREIGN KEY ("sourceId")
      REFERENCES "Project"(id) ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "ReportObjectLink_targetId_fkey" FOREIGN KEY ("targetId")
      REFERENCES "Project"(id) ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "ReportObjectLink_not_self" CHECK ("sourceId" <> "targetId");

  ALTER TABLE "ProjectStatus" ADD COLUMN "titleOverride" text, ADD COLUMN note text;
  INSERT INTO "ProjectStatus" (id, "reportSectionId", "projectId", status, "createdAt", "updatedAt", "titleOverride", note)
  SELECT id, "reportSectionId", "activityId", status, "createdAt", "updatedAt", "titleOverride", note
  FROM "ActivityStatus";

  ALTER TABLE "Decision" RENAME COLUMN "productId" TO "projectId";
  ALTER TABLE "Decision" RENAME CONSTRAINT "Decision_productId_fkey" TO "Decision_projectId_fkey";
  ALTER INDEX "Decision_productId_idx" RENAME TO "Decision_projectId_idx";

  -- Stage requirements now depend on assignments at write time. Keep historical
  -- arrays intact even if the administrator has since reassigned a stage.
  DECLARE
    kind text;
    changed boolean;
  BEGIN
    FOREACH kind IN ARRAY ARRAY['Item', 'Risk', 'Decision'] LOOP
      EXECUTE format('CREATE TEMP TABLE expected_records ON COMMIT DROP AS
        SELECT (to_jsonb(r) - ''activityId'') || jsonb_build_object(''projectId'',
          coalesce("projectId", "activityId")) AS payload FROM %I r', kind);
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I, DROP CONSTRAINT %I',
        kind, kind || '_parent_xor_check', kind || '_parent_stage_names_check');
      EXECUTE format('UPDATE %I SET "projectId" = "activityId" WHERE "activityId" IS NOT NULL', kind);
      EXECUTE format('ALTER TABLE %I ALTER COLUMN "projectId" SET NOT NULL, DROP COLUMN "activityId"', kind);
      EXECUTE format($check$ALTER TABLE %I ADD CONSTRAINT %I
        CHECK (NOT ('' = ANY("stageNames")))$check$, kind, kind || '_stage_names_check');
      EXECUTE format('WITH actual AS (SELECT to_jsonb(r) AS payload FROM %I r)
        SELECT EXISTS ((TABLE expected_records EXCEPT ALL TABLE actual)
             UNION ALL (TABLE actual EXCEPT ALL TABLE expected_records))', kind) INTO changed;
      IF changed THEN
        RAISE EXCEPTION 'Record mismatch in %', kind;
      END IF;
      DROP TABLE pg_temp.expected_records;
    END LOOP;
  END;

  IF EXISTS (WITH actual AS (
      SELECT id, name, archived, "createdAt", "updatedAt", "groupId", "jiraAccounts"
      FROM "Project"
    ) (TABLE expected_objects EXCEPT ALL TABLE actual)
        UNION ALL (TABLE actual EXCEPT ALL TABLE expected_objects)) THEN
    RAISE EXCEPTION 'Report object mismatch';
  END IF;
  IF EXISTS ((TABLE expected_leads EXCEPT ALL TABLE "ProjectLead")
        UNION ALL (TABLE "ProjectLead" EXCEPT ALL TABLE expected_leads)) THEN
    RAISE EXCEPTION 'Report lead mismatch';
  END IF;
  IF EXISTS (WITH actual AS (
      SELECT id, "reportSectionId", "projectId", status, "createdAt", "updatedAt",
        "titleOverride", note FROM "ProjectStatus"
    ) (TABLE expected_statuses EXCEPT ALL TABLE actual)
        UNION ALL (TABLE actual EXCEPT ALL TABLE expected_statuses)) THEN
    RAISE EXCEPTION 'Weekly contribution mismatch';
  END IF;

  ALTER TABLE "Project" DROP COLUMN "leadId";
  DROP TABLE "GroupProduct", "ActivityStatus", "ProjectActivityLead";
  DROP TABLE "ProjectActivity";
END
$conversion$;
COMMIT;

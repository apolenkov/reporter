import { itemOutcomeStateSchema } from "@weeklyreport/shared";
import { expect, it } from "vitest";

import { SEED_STAGES } from "../../support/seed-constants.js";
import { seedActiveSections } from "../seed-advanced.active-sections.js";
import { seedRisks } from "../seed-advanced/seed-advanced.risks.js";
import { seedStageAssignments } from "../seed-advanced/seed-advanced.stage-assignments.js";
import { ownershipKey } from "./seed-advanced.stage-names.js";
import { composedStore, stageNamesOf } from "./seed-advanced.stage-ownership.fixtures.js";

it("restores an actually paused stored item through the active-section producer", async () => {
  const storage = composedStore();
  const { ownership } = await seedStageAssignments(storage.prisma);
  await seedActiveSections(storage.prisma, ownership);
  const item = [...storage.tables.item.values()].find(
    (entry) => entry.type === "current" && entry.workflowStatus === "in_progress",
  );
  if (!item) throw new Error("Expected current deterministic item");
  const paused = {
    ...item,
    workflowStatus: "paused",
    pausedReason: "Synthetic admitted pause",
    nextStepText: null,
  };
  expect(
    itemOutcomeStateSchema.safeParse({
      type: item.type,
      workflowStatus: paused.workflowStatus,
      pausedReason: paused.pausedReason,
      nextStepText: paused.nextStepText,
    }).success,
  ).toBe(true);
  storage.tables.item.set(String(item.id), paused);
  await seedActiveSections(storage.prisma, ownership);
  const restored = storage.tables.item.get(String(item.id));
  expect(restored).toMatchObject({
    id: item.id,
    stableId: item.stableId,
    workflowStatus: "in_progress",
    pausedReason: null,
  });
  expect(
    itemOutcomeStateSchema.safeParse({
      type: restored?.type,
      workflowStatus: restored?.workflowStatus,
      pausedReason: restored?.pausedReason,
      nextStepText: null,
    }).success,
  ).toBe(true);
});

it("keeps Olga's Testing and DevOps evidence without emitting explicit status overrides", async () => {
  const storage = composedStore();
  const { ownership } = await seedStageAssignments(storage.prisma);
  await seedActiveSections(storage.prisma, ownership);
  await seedRisks(storage.prisma, ownership);
  const olga = "a0000000-0000-4000-8000-000000000015";
  const payment = "a0000000-0000-4000-8000-000000000209";
  const section = [...storage.tables.reportSection.values()].find(
    (entry) => entry.authorId === olga,
  );
  expect(section).toBeDefined();
  for (const [name, severity] of [
    ["Testing", "at-risk"],
    ["DevOps", "blocked"],
  ]) {
    const stage = SEED_STAGES.find((entry) => entry.name === name);
    expect(ownership.get(ownershipKey(olga, payment))).toContain(name);
    expect(
      [...storage.tables.stageStatus.values()].filter(
        (entry) =>
          entry.reportSectionId === section?.id &&
          entry.projectId === payment &&
          entry.stageId === stage?.id,
      ),
    ).toEqual([]);
    expect(
      [...storage.tables.risk.values()].some(
        (entry) =>
          entry.reportSectionId === section?.id &&
          entry.projectId === payment &&
          stageNamesOf(entry.stageNames).includes(String(name)) &&
          entry.severity === severity,
      ),
    ).toBe(true);
  }
});

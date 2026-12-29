// Characterization pins for the fill-from row-mappers and predicates extracted
// from LeadFormPrismaRepository.fillFromSection: the next→current status remap
// table, the projectId carry rule, and the exact createMany field mapping.
import { draftSaveSchema } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  carryableDecisions,
  carryableRisks,
  isCarryable,
  remapNextToCurrentStatus,
  toFilledDecisionRows,
  toFilledItemRows,
  toFilledRiskRows,
} from "./fill-from.derive";

const TARGET = "22222222-2222-4222-8222-222222222222";
const PROJECT = "11111111-1111-4111-8111-111111111111";
const UNSTAGED_PROJECT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("remapNextToCurrentStatus", () => {
  it("maps planned → in_progress", () => {
    expect(remapNextToCurrentStatus("planned")).toBe("in_progress");
  });
  it("maps postponed → in_progress", () => {
    expect(remapNextToCurrentStatus("postponed")).toBe("in_progress");
  });
  it("passes in_progress / paused / done through unchanged", () => {
    expect(remapNextToCurrentStatus("in_progress")).toBe("in_progress");
    expect(remapNextToCurrentStatus("paused")).toBe("paused");
    expect(remapNextToCurrentStatus("done")).toBe("done");
  });
});

describe("isCarryable", () => {
  const targetIds = new Set([PROJECT, UNSTAGED_PROJECT]);

  it("carries a staged project assigned to the target", () => {
    expect(isCarryable({ projectId: PROJECT }, targetIds)).toBe(true);
  });
  it("carries an unstaged project attached to the target", () => {
    expect(isCarryable({ projectId: UNSTAGED_PROJECT }, targetIds)).toBe(true);
  });
  it("excludes a project not attached to the target", () => {
    expect(isCarryable({ projectId: "other" }, targetIds)).toBe(false);
  });
  it("excludes a row when the target has no projects", () => {
    expect(isCarryable({ projectId: UNSTAGED_PROJECT }, new Set())).toBe(false);
  });
});

describe("carryable risks and decisions", () => {
  const targetIds = new Set([PROJECT, UNSTAGED_PROJECT]);
  const risk = { projectId: PROJECT, impact: "delay", mitigation: "add QA" };

  it("never copies an incomplete source risk and keeps complete ones", () => {
    const rows = [
      { id: "complete", ...risk },
      { id: "no-impact", ...risk, impact: null },
      { id: "no-mitigation", ...risk, mitigation: null },
      { id: "detached", ...risk, projectId: "other" },
    ];
    expect(carryableRisks(rows, targetIds).map(({ id }) => id)).toEqual(["complete"]);
  });

  it("never copies an incomplete source decision, resolved or not", () => {
    const rows = [
      { id: "complete", projectId: UNSTAGED_PROJECT, impact: "scope" },
      { id: "draft", projectId: PROJECT, impact: null },
      { id: "resolved-draft", projectId: PROJECT, impact: null, resolvedAt: 1 },
    ];
    expect(carryableDecisions(rows, targetIds).map(({ id }) => id)).toEqual(["complete"]);
  });
});

describe("toFilledItemRows", () => {
  it("maps to Current-Week rows with carriedOver:false and the status remap", () => {
    const rows = toFilledItemRows(
      [
        {
          projectId: PROJECT,
          text: "Ship it",
          tag: "feature",
          workflowStatus: "planned",
          pausedReason: null,
          stageNames: ["Development"],
        },
        {
          projectId: UNSTAGED_PROJECT,
          text: "Triage",
          tag: "chore",
          workflowStatus: "paused",
          pausedReason: "Waiting for the upstream delivery",
          stageNames: [],
        },
      ],
      TARGET,
    );

    expect(rows).toEqual([
      {
        reportSectionId: TARGET,
        projectId: PROJECT,
        type: "current",
        text: "Ship it",
        tag: "feature",
        workflowStatus: "in_progress",
        pausedReason: null,
        carriedOver: false,
        stageNames: ["Development"],
      },
      {
        reportSectionId: TARGET,
        projectId: UNSTAGED_PROJECT,
        type: "current",
        text: "Triage",
        tag: "chore",
        workflowStatus: "paused",
        pausedReason: "Waiting for the upstream delivery",
        carriedOver: false,
        stageNames: [],
      },
    ]);
    expect(
      draftSaveSchema.safeParse({
        reportSectionId: TARGET,
        version: 1,
        projectStatuses: [],
        items: rows,
        risks: [],
        decisions: [],
      }).success,
    ).toBe(true);
  });
});

describe("toFilledRiskRows", () => {
  it("maps risk fields and stageNames passthrough onto the target section", () => {
    const rows = toFilledRiskRows(
      [
        {
          projectId: PROJECT,
          risk: "Scope creep",
          impact: "High",
          mitigation: "Cut scope",
          severity: "at-risk",
          stageNames: ["Development"],
        },
      ],
      TARGET,
    );

    expect(rows).toEqual([
      {
        reportSectionId: TARGET,
        projectId: PROJECT,
        risk: "Scope creep",
        impact: "High",
        mitigation: "Cut scope",
        severity: "at-risk",
        stageNames: ["Development"],
      },
    ]);
  });
});

describe("toFilledDecisionRows", () => {
  it("maps decision fields, nulling deadline/resolvedAt when absent", () => {
    const deadline = new Date("2026-02-01T00:00:00.000Z");
    const rows = toFilledDecisionRows(
      [
        {
          text: "Go with Postgres",
          owner: "Lead",
          deadline,
          impact: "Infra",
          resolvedAt: null,
          stageNames: [],
          projectId: PROJECT,
        },
      ],
      TARGET,
    );

    expect(rows).toEqual([
      {
        reportSectionId: TARGET,
        text: "Go with Postgres",
        owner: "Lead",
        deadline,
        impact: "Infra",
        resolvedAt: null,
        stageNames: [],
        projectId: PROJECT,
      },
    ]);
  });
});

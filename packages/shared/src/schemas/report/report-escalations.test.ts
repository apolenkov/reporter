import { describe, expect, it } from "vitest";

import { statusRuleProductId, statusRuleSection } from "../../test-utils.js";
import { reportSectionReadModelSchema } from "../report-sections/record-omission-disclosure/section.schema.js";
import { escalationSchema } from "./report/report.schema.js";
import { buildEscalationsFromReadSections } from "./report-escalations.js";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const FIRST_SECTION_ID = "10000000-0000-4000-8000-000000000002";
const SECOND_SECTION_ID = "10000000-0000-4000-8000-000000000003";
const FIRST_AUTHOR_ID = "10000000-0000-4000-8000-000000000004";
const SECOND_AUTHOR_ID = "10000000-0000-4000-8000-000000000005";
const FIRST_PRODUCT_ID = "10000000-0000-4000-8000-000000000006";
const SECOND_PRODUCT_ID = "10000000-0000-4000-8000-000000000007";

function section(input: {
  readonly reportSectionId: string;
  readonly authorId: string;
  readonly projectId: string;
  readonly trafficLight: "red" | "yellow";
  readonly risk: string;
  readonly stageNames?: readonly string[];
  readonly severity: "blocked" | "at-risk";
}) {
  return reportSectionReadModelSchema.parse({
    reportSectionId: input.reportSectionId,
    reportId: REPORT_ID,
    authorId: input.authorId,
    authorName: "Same Lead",
    authorRole: "lead",
    version: 1,
    status: "submitted",
    submittedAt: null,
    projects: [
      {
        projectId: input.projectId,
        projectName: "Same Product",
        trafficLight: input.trafficLight,
      },
    ],
    items: [],
    risks: [
      {
        projectId: input.projectId,
        risk: input.risk,
        impact: "Delivery impact",
        mitigation: "Assigned mitigation",
        severity: input.severity,
        stageNames: input.stageNames ?? ["Development"],
      },
    ],
    decisions: [],
  });
}

describe("buildEscalationsFromReadSections", () => {
  it.each([
    ["blocked", "blocked"],
    ["at-risk", "unresolved_risk"],
  ] as const)("keeps a %s risk on a project without stages", (severity, type) => {
    const source = section({
      reportSectionId: FIRST_SECTION_ID,
      authorId: FIRST_AUTHOR_ID,
      projectId: FIRST_PRODUCT_ID,
      trafficLight: "red",
      risk: "Delivery delay",
      severity,
      stageNames: [],
    });
    const entries = buildEscalationsFromReadSections([source]);
    expect(entries).toHaveLength(1);
    expect(escalationSchema.parse(entries[0])).toMatchObject({
      type,
      productId: FIRST_PRODUCT_ID,
      description: "Delivery delay",
      stageName: "",
    });
  });

  it("retains stable product and author identities when display names collide", () => {
    const escalations = buildEscalationsFromReadSections([
      section({
        reportSectionId: FIRST_SECTION_ID,
        authorId: FIRST_AUTHOR_ID,
        projectId: FIRST_PRODUCT_ID,
        trafficLight: "red",
        risk: "First blocker",
        severity: "blocked",
      }),
      section({
        reportSectionId: SECOND_SECTION_ID,
        authorId: SECOND_AUTHOR_ID,
        projectId: SECOND_PRODUCT_ID,
        trafficLight: "yellow",
        risk: "Second risk",
        severity: "at-risk",
      }),
    ]);

    expect(escalations).toEqual([
      expect.objectContaining({
        type: "blocked",
        productId: FIRST_PRODUCT_ID,
        authorId: FIRST_AUTHOR_ID,
        description: "First blocker",
      }),
      expect.objectContaining({
        type: "unresolved_risk",
        productId: SECOND_PRODUCT_ID,
        authorId: SECOND_AUTHOR_ID,
        description: "Second risk",
      }),
    ]);
  });

  it("retains each lead's blocker of a shared red product", () => {
    const sections = [
      section({
        reportSectionId: FIRST_SECTION_ID,
        authorId: FIRST_AUTHOR_ID,
        projectId: FIRST_PRODUCT_ID,
        trafficLight: "red",
        risk: "First blocker",
        severity: "blocked",
      }),
      section({
        reportSectionId: SECOND_SECTION_ID,
        authorId: SECOND_AUTHOR_ID,
        projectId: FIRST_PRODUCT_ID,
        trafficLight: "red",
        risk: "Second blocker",
        severity: "blocked",
      }),
    ];
    const before = structuredClone(sections);

    const escalations = buildEscalationsFromReadSections(sections);

    expect(escalations).toEqual([
      expect.objectContaining({
        type: "blocked",
        productId: FIRST_PRODUCT_ID,
        authorId: FIRST_AUTHOR_ID,
        description: "First blocker",
      }),
      expect.objectContaining({
        type: "blocked",
        productId: FIRST_PRODUCT_ID,
        authorId: SECOND_AUTHOR_ID,
        description: "Second blocker",
      }),
    ]);
    expect(sections).toEqual(before);
  });

  it("gives one signal per product marked without a risk, after the recorded risks", () => {
    const own = statusRuleSection();
    const marksOf = (sections: readonly (typeof own)[]) =>
      buildEscalationsFromReadSections(sections).filter(({ type }) => type === "unbacked_mark");
    const coOwner = {
      ...own,
      reportSectionId: SECOND_SECTION_ID,
      authorId: SECOND_AUTHOR_ID,
      risks: [],
      projects: own.projects.slice(1, 2).map((project) => ({
        ...project,
        ownedStages: project.ownedStages.map((stage) => ({ ...stage, status: "red" as const })),
      })),
    };

    expect(marksOf([own])).toEqual([
      expect.objectContaining({ productId: statusRuleProductId(0), mark: "red" }),
      expect.objectContaining({ productId: statusRuleProductId(1), mark: "yellow" }),
    ]);
    expect(marksOf([own, coOwner])).toEqual([
      expect.objectContaining({ productId: statusRuleProductId(0), mark: "red" }),
      expect.objectContaining({
        productId: statusRuleProductId(1),
        mark: "red",
        authorId: SECOND_AUTHOR_ID,
      }),
    ]);
    expect(buildEscalationsFromReadSections([own]).map(({ type }) => type)).toEqual([
      "blocked",
      "blocked",
      "blocked",
      "unresolved_risk",
      "unbacked_mark",
      "unbacked_mark",
    ]);
  });
});

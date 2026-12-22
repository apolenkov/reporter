import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import { CROSS_PRODUCT_ID } from "../section-slide-model-helpers";
import { buildSectionProductProjection } from "./section-slide-product-projection";

const section = (over: ReportSectionFixture = {}): ReportSectionReadModel =>
  makeReportSectionFixture({
    reportSectionId: "sec-1",
    reportId: "rep-1",
    authorId: "lead-1",
    authorName: "Lead One",
    projects: [{ projectId: "p1", projectName: "Alpha", trafficLight: null }],
    ...over,
  });

describe("buildSectionProductProjection — published stages", () => {
  it("shows the stage status of the publication and derives one that was not stored", () => {
    const stage = {
      stageId: "s1",
      stageName: "Development",
      sortOrder: 1,
      status: "green",
    } as const;
    const { productSlides } = buildSectionProductProjection(
      section({
        projects: [
          {
            projectId: "p1",
            projectName: "Alpha",
            trafficLight: null,
            ownedStages: [
              { ...stage, frozenStatus: "red" },
              { ...stage, stageId: "s2", stageName: "Testing", sortOrder: 2 },
            ],
          },
        ],
      }),
    );

    expect(productSlides[0]?.stages.map(({ status }) => status)).toEqual(["red", "green"]);
  });
});

describe("buildSectionProductProjection — cross-product slide", () => {
  it("omits the cross-product slide when nothing references a null/unowned project", () => {
    const projection = buildSectionProductProjection(
      section({
        items: [
          {
            type: "current",
            text: "own item",
            tag: "",
            workflowStatus: "in_progress",
            carriedOver: false,
            projectId: "p1",
            stageNames: [],
          },
        ],
      }),
    );
    expect(projection.productSlides.some((slide) => slide.id === CROSS_PRODUCT_ID)).toBe(false);
  });

  it("adds a cross-product slide when an item references no known project", () => {
    const projection = buildSectionProductProjection(
      section({
        items: [
          {
            type: "current",
            text: "orphan item",
            tag: "",
            workflowStatus: "in_progress",
            carriedOver: false,
            projectId: "unowned-product",
            stageNames: [],
          },
        ],
      }),
    );
    const crossSlide = projection.productSlides.find((slide) => slide.id === CROSS_PRODUCT_ID);
    expect(crossSlide?.currentItems).toEqual(["orphan item"]);
  });

  it("keeps ranks for cross-product priorities", () => {
    const projection = buildSectionProductProjection(
      section({
        items: [
          {
            type: "current",
            text: " ranked orphan ",
            tag: "",
            workflowStatus: "in_progress",
            carriedOver: false,
            projectId: "unowned-product",
            stageNames: [],
            priorityRank: 2,
          },
        ],
      }),
    );
    const crossSlide = projection.productSlides.find((slide) => slide.id === CROSS_PRODUCT_ID);

    expect(crossSlide?.priorities).toEqual(["ranked orphan"]);
    expect(crossSlide?.itemRanks).toEqual({ "ranked orphan": 2 });
  });

  it("keeps next commitments and cancellation reasons concise in slide text", () => {
    const projection = buildSectionProductProjection(
      section({
        items: [
          {
            type: "current",
            text: "Delivered API endpoints",
            tag: "",
            workflowStatus: "in_progress",
            carriedOver: false,
            projectId: "p1",
            nextStepText: "Validate production metrics",
          },
          {
            type: "next",
            text: "Migrate legacy client",
            tag: "",
            workflowStatus: "planned",
            carriedOver: false,
            projectId: "unowned-product",
            resolution: {
              kind: "wont_do",
              eventId: "10000000-0000-4000-8000-000000000101",
              reason: "The dependency was retired",
              actorId: "10000000-0000-4000-8000-000000000102",
              actorName: "Lead One",
              occurredAt: "2026-09-05T08:30:00.000Z",
              previousState: {
                type: "next",
                workflowStatus: "planned",
                pausedReason: null,
                nextStepText: null,
                text: null,
              },
            },
          },
        ],
      }),
    );

    expect(projection.productSlides[0]?.currentItems).toEqual([
      "Delivered API endpoints — Next: Validate production metrics",
    ]);
    expect(
      projection.productSlides.find((slide) => slide.id === CROSS_PRODUCT_ID)?.nextItems,
    ).toEqual(["Migrate legacy client — Won't do: The dependency was retired"]);
  });
});

it("does not color a stage by a risk its author has not finished", () => {
  const stage = { stageId: "s1", stageName: "Development", sortOrder: 1, status: null };
  const { productSlides } = buildSectionProductProjection(
    section({
      projects: [
        { projectId: "p1", projectName: "Alpha", trafficLight: null, ownedStages: [stage] },
      ],
      risks: [
        {
          projectId: "p1",
          risk: "Vendor outage",
          impact: "Build stopped",
          mitigation: "",
          severity: "blocked",
          stageNames: ["Development"],
        },
      ],
    }),
  );
  expect(productSlides[0]).toMatchObject({ status: null, stages: [{ status: null }] });
});

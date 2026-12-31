import { describe, expect, it } from "vitest";

import {
  makeProjectFixture,
  makeReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import { buildSlideGridModel } from "./slide-grid-model";
import type { GridProductCard } from "./slide-grid-products";

const cardOf = (model: ReturnType<typeof buildSlideGridModel>, id: string): GridProductCard => {
  const card = model.products.find((product) => product.id === id);
  if (!card) throw new Error(`card ${id} missing`);
  return card;
};

describe("buildSlideGridModel — unstaged weekly notes", () => {
  it("keeps weekly notes by id across a rename and blank override without records", () => {
    const first = makeProjectFixture({
      projectId: "u1",
      projectName: "Operations",
      titleOverride: "  On call  ",
      note: "  First note  ",
      stageSet: [],
      ownedStages: [],
      trafficLight: null,
    });
    const second = makeProjectFixture({
      projectId: "u2",
      projectName: "Operations",
      titleOverride: " ".repeat(3),
      note: "Second note",
      stageSet: [],
      ownedStages: [],
      trafficLight: null,
    });
    const model = buildSlideGridModel({
      section: makeReportSectionFixture({
        projects: [first, second],
        items: [
          {
            projectId: "u1",
            type: "current",
            text: "Shift handoff",
            tag: "ops",
            workflowStatus: "in_progress",
            carriedOver: false,
            stageNames: [],
          },
        ],
      }),
    });

    expect(cardOf(model, "u1")).toMatchObject({
      name: "On call",
      noData: false,
      subsections: [{ kind: "product-level", note: "First note" }],
    });
    expect(cardOf(model, "u2")).toMatchObject({
      name: "Operations",
      noData: false,
      subsections: [{ kind: "product-level", note: "Second note" }],
    });
    expect(first.projectName).toBe("Operations");
  });

  it("does not create a product-level row for a blank or invisible weekly note", () => {
    const model = buildSlideGridModel({
      section: makeReportSectionFixture({
        projects: [
          makeProjectFixture({
            projectId: "u-empty",
            projectName: "Empty",
            note: " ".repeat(3),
            stageSet: [],
            ownedStages: [],
            trafficLight: null,
          }),
          makeProjectFixture({
            projectId: "u-zwsp",
            projectName: "Invisible",
            note: "\u200B",
            stageSet: [],
            ownedStages: [],
            trafficLight: null,
          }),
          makeProjectFixture({
            projectId: "staged",
            projectName: "Staged",
            note: "Ignored when stages exist",
            stageSet: [{ stageId: "s1", stageName: "Development", sortOrder: 1 }],
            ownedStages: [],
            trafficLight: null,
          }),
        ],
      }),
    });

    expect(cardOf(model, "u-empty")).toMatchObject({ noData: true, subsections: [] });
    expect(cardOf(model, "u-zwsp")).toMatchObject({ noData: true, subsections: [] });
    expect(cardOf(model, "staged")).toMatchObject({ noData: true, subsections: [] });
  });
});

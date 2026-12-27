import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { meetingProducts } from "../product-scope/meeting-slide-products";
import { buildSectionSlideModel } from "./section-slide-model";
import { makeSection, PRODUCT_ID } from "./section-slide-utils.fixtures";

describe("section slide utilities — risk stories and urgency", () => {
  it.each([
    { linked: true, severity: "blocked" as const, urgency: "red" },
    { linked: false, severity: "blocked" as const, urgency: "red" },
    { linked: true, severity: "at-risk" as const, urgency: "yellow" },
    { linked: false, severity: "at-risk" as const, urgency: "yellow" },
  ])(
    "shows Activity urgency on its slide without changing Product health: %j",
    ({ linked, severity, urgency }) => {
      const activityId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const model = buildSectionSlideModel(
        makeSection({
          activities: [
            {
              activityId,
              activityName: "Operations",
              status: "green",
              derivedStatus: null,
              linkedProducts: linked
                ? [{ productId: PRODUCT_ID, productName: "Core Product" }]
                : [],
            },
          ],
          risks: [
            {
              id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
              projectId: null,
              activityId,
              risk: "Activity dependency",
              impact: "Delivery delayed",
              mitigation: "Escalate",
              severity,
            },
          ],
        }),
      );
      const slides = meetingProducts(model, "lead", "en");
      const withRisk = expectDefined(slides.find((product) => product.risks.length === 1));

      expect(withRisk.status).toBe(urgency);
      // The product itself has an old yellow mark and no risk, so no status.
      expect(model.grid?.products.find((product) => product.id === PRODUCT_ID)?.status).toBeNull();
    },
  );

  it("requires a risk story when a severity-flagged risk carries no text yet", () => {
    // The red/yellow signal that demands an explanation must itself be
    // risk-derived: a draft risk flagged blocked but not yet written up
    // counts as a signal without a story.
    const slide = buildSectionSlideModel(
      makeSection({
        risks: [
          {
            id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            projectId: PRODUCT_ID,
            risk: "",
            impact: "",
            mitigation: "",
            severity: "blocked",
            stageNames: [],
          },
        ],
      }),
    );

    expect(slide.tone).toBe("blocked");
    expect(slide.readiness).toContainEqual(
      expect.objectContaining({
        id: "risks",
        status: "needs-work",
        required: true,
      }),
    );
    expect(slide.score).toBeLessThan(100);
  });

  it("stale persisted red with zero risks has no status and demands no risk story", () => {
    // The confirmed bug: a persisted red traffic light and red owned stage
    // with NO backing risk must not drive readiness — the visible badge
    // derives green (unbacked severity collapses), so the deck cannot demand
    // "Explain the At risk or Blocked status" for a signal it does not show.
    const slide = buildSectionSlideModel(
      makeSection({
        projects: [
          {
            projectId: PRODUCT_ID,
            projectName: "Core Product",
            trafficLight: "red",
            ownedStages: [
              {
                stageId: "99999999-9999-4999-8999-999999999999",
                stageName: "Build",
                sortOrder: 1,
                status: "red",
              },
            ],
          },
        ],
        risks: [],
      }),
    );

    const product = expectDefined(slide.productSlides[0]);
    expect(product.status).toBeNull();
    expect(slide.blockedCount).toBe(0);
    expect(slide.atRiskCount).toBe(0);
    expect(slide.tone).not.toBe("blocked");
    expect(slide.readiness).toContainEqual(
      expect.objectContaining({
        id: "risks",
        status: "optional",
        required: false,
        detail: "No active risk signal",
      }),
    );
  });

  it("risk-backed red counts the derived project and the blocked risk independently", () => {
    const slide = buildSectionSlideModel(
      makeSection({
        projects: [
          {
            projectId: PRODUCT_ID,
            projectName: "Core Product",
            trafficLight: "green",
            ownedStages: [
              {
                stageId: "99999999-9999-4999-8999-999999999999",
                stageName: "Build",
                sortOrder: 1,
                status: "red",
              },
            ],
          },
        ],
        risks: [
          {
            id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            projectId: PRODUCT_ID,
            risk: "Vendor outage",
            impact: "Build stopped",
            mitigation: "Escalate",
            severity: "blocked",
            stageNames: ["Build"],
          },
        ],
      }),
    );

    const product = expectDefined(slide.productSlides[0]);
    expect(product.status).toBe("red");
    // Derived-red project (1) + blocked project risk (1) stay independent.
    expect(slide.blockedCount).toBe(2);
    expect(slide.tone).toBe("blocked");
    expect(slide.readiness).toContainEqual(
      expect.objectContaining({ id: "risks", status: "ready", required: true }),
    );
  });

  it("cross-product slide always carries a null status, so it never enters severity counts", () => {
    // statusCounts relies on this invariant INSTEAD of filtering by real
    // project id: if the synthetic slide ever gains a derived status, this
    // pin fires and statusCounts must be revisited.
    const slide = buildSectionSlideModel(
      makeSection({
        items: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            projectId: null,
            type: "current",
            text: "Org-wide incident follow-up",
            tag: "delivery",
            workflowStatus: "in_progress",
            carriedOver: false,
          },
        ],
      }),
    );

    const cross = expectDefined(slide.productSlides.find((p) => p.id === "cross-product"));
    expect(cross.currentItems).toEqual(["Org-wide incident follow-up"]);
    expect(cross.status).toBeNull();
    expect(slide.blockedCount).toBe(0);
    expect(slide.atRiskCount).toBe(0);
  });
});

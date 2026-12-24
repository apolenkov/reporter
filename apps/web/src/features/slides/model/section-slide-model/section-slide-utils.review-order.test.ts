import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { buildProductScopedSlides } from "../product-scoped-slides";
import { buildSectionSlideModel } from "./section-slide-model";
import { sortSlidesForReview } from "./section-slide-pagination";
import {
  AUTHOR_ID,
  makeSection,
  PRODUCT_ID,
  PRODUCT_TWO_ID,
  SECTION_ID,
} from "./section-slide-utils.fixtures";

describe("section slide utilities — review order and product scope", () => {
  it("sorts head review slides by risk before score", () => {
    const ready = buildSectionSlideModel(makeSection({ authorName: "Ready" }));
    const warning = buildSectionSlideModel(
      makeSection({
        authorName: "Warning",
        items: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            projectId: PRODUCT_ID,
            type: "current",
            text: "Closed release blockers",
            tag: "delivery",
            workflowStatus: "done",
            carriedOver: false,
          },
          {
            id: "66666666-6666-4666-8666-666666666666",
            projectId: PRODUCT_ID,
            type: "next",
            text: "Prepare rollout notes",
            tag: "delivery",
            workflowStatus: "planned",
            carriedOver: false,
          },
        ],
      }),
    );
    const blocked = buildSectionSlideModel(
      makeSection({
        authorName: "Blocked",
        items: [],
        // Blocked tone must be risk-backed: a bare persisted red without a
        // risk derives green and no longer sorts first.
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

    expect(blocked.currentCount).toBe(0);
    expect(blocked.nextCount).toBe(0);
    expect(blocked.blockedCount).toBeGreaterThan(0);

    expect(sortSlidesForReview([ready, warning, blocked]).map((s) => s.tone)).toEqual([
      "blocked",
      "warning",
      "ready",
    ]);
  });

  it("transposes per-lead sections into one slide per product (product scope)", () => {
    const SECTION_TWO_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const AUTHOR_TWO_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

    const alice = makeSection({
      reportSectionId: SECTION_ID,
      authorId: AUTHOR_ID,
      authorName: "Alice",
      status: "submitted",
      submittedAt: new Date("2026-05-20T10:00:00Z"),
      projects: [
        {
          projectId: PRODUCT_ID,
          projectName: "Core Product",
          trafficLight: "green",
          ownedStages: [],
        },
        {
          projectId: PRODUCT_TWO_ID,
          projectName: "Data Portal",
          trafficLight: "yellow",
          ownedStages: [],
        },
      ],
      items: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001",
          projectId: PRODUCT_ID,
          type: "current",
          text: "Alice core work",
          tag: "delivery",
          workflowStatus: "done",
          carriedOver: false,
        },
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0002",
          projectId: PRODUCT_TWO_ID,
          type: "next",
          text: "Alice portal next",
          tag: "delivery",
          workflowStatus: "planned",
          carriedOver: false,
        },
      ],
      risks: [],
      decisions: [],
    });

    const bob = makeSection({
      reportSectionId: SECTION_TWO_ID,
      authorId: AUTHOR_TWO_ID,
      authorName: "Bob",
      status: "draft",
      submittedAt: null,
      projects: [
        {
          projectId: PRODUCT_ID,
          projectName: "Core Product",
          trafficLight: "red",
          ownedStages: [],
        },
      ],
      items: [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0003",
          projectId: PRODUCT_ID,
          type: "current",
          text: "Bob core work",
          tag: "delivery",
          workflowStatus: "in_progress",
          carriedOver: false,
        },
      ],
      // The blocked tone must come from a risk: Bob's persisted red alone
      // derives green under status-risk-unification.
      risks: [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0005",
          projectId: PRODUCT_ID,
          risk: "Core rollout blocked",
          impact: "Release slips",
          mitigation: "Escalate to head",
          severity: "blocked",
          stageNames: ["Development"],
        },
      ],
      decisions: [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0004",
          text: "Shared roadmap call",
          owner: "Head",
          deadline: null,
          impact: "Cross-product",
          resolvedAt: null,
          productId: null,
        },
      ],
    });

    const slides = buildProductScopedSlides([alice, bob]);
    const byName = Object.fromEntries(slides.map((s) => [s.ownerName, s]));

    expect(slides.map((s) => s.ownerName).sort()).toEqual([
      "Core Product",
      "Data Portal",
      "Shared context",
    ]);

    // Shared product aggregates both leads' items; Bob's blocked risk drives
    // the blocked tone; contributing leads replace the product subtitle.
    const core = expectDefined(byName["Core Product"]);
    expect(core.ownerRole).toBe("product");
    expect(core.products).toEqual(["Alice", "Bob"]);
    expect([...core.currentItems].sort()).toEqual(["Alice core work", "Bob core work"]);
    expect(core.tone).toBe("blocked");

    // Single-owner product carries only that lead's content.
    const portal = expectDefined(byName["Data Portal"]);
    expect(portal.products).toEqual(["Alice"]);
    expect(portal.nextItems).toEqual(["Alice portal next"]);

    // Cross-product decisions land in a synthetic Shared context slide.
    const shared = expectDefined(byName["Shared context"]);
    expect(shared.decisions).toEqual(["Shared roadmap call"]);
    expect(shared.products).toEqual(["Bob"]);
  });
});

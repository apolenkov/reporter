import { describe, expect, it } from "vitest";

import {
  STATUS_RULE_CASES,
  STATUS_RULE_STAGE,
  statusRuleProductId,
  statusRuleSection,
} from "../test-utils.js";
import {
  activityStatusIn,
  deriveProductStatus,
  deriveStageStatus,
  productStatusIn,
  stageStatusIn,
} from "./product-status.js";

const PRODUCT_ID = statusRuleProductId(0);
const DETAILS = { impact: "Delivery slips", mitigation: "Escalate" } as const;

const statusWith = (
  risk: {
    readonly projectId?: string | null;
    readonly risk?: string;
    readonly impact: string | null;
    readonly mitigation: string | null;
    readonly stageNames?: readonly string[];
  },
  severity: "blocked" | "at-risk" = "blocked",
) =>
  deriveProductStatus(
    {
      projectId: PRODUCT_ID,
      trafficLight: "red",
      ownedStages: [{ stageName: STATUS_RULE_STAGE, status: "green" }],
    },
    [{ projectId: PRODUCT_ID, severity, stageNames: [STATUS_RULE_STAGE], ...risk }],
  ).status;

describe("the product status rule", () => {
  it.each(STATUS_RULE_CASES.map((entry, index) => ({ ...entry, index })))(
    "$name: status $status, mark without a risk $unbackedMark",
    ({ index, status, unbackedMark }) => {
      const section = statusRuleSection();
      const project = section.projects[index];

      expect(project && productStatusIn(section, project)).toEqual({ status, unbackedMark });
    },
  );

  it("takes the worst stage and the worst mark of the product", () => {
    expect(
      deriveProductStatus(
        {
          projectId: PRODUCT_ID,
          trafficLight: null,
          ownedStages: [
            { stageName: "Design", status: "yellow" },
            { stageName: "Development", status: "red" },
            { stageName: "Pilot", status: null },
          ],
        },
        [{ projectId: PRODUCT_ID, severity: "at-risk", stageNames: ["Pilot"], ...DETAILS }],
      ),
    ).toEqual({ status: "yellow", unbackedMark: "red" });
  });

  it("keeps the given status of a product without own stages", () => {
    expect(
      deriveProductStatus({ projectId: PRODUCT_ID, trafficLight: "yellow", ownedStages: [] }, []),
    ).toEqual({ status: "yellow", unbackedMark: null });
    expect(deriveProductStatus({ projectId: PRODUCT_ID, trafficLight: "red" }, [])).toEqual({
      status: "red",
      unbackedMark: null,
    });
  });

  it("reads an unknown stored mark as no mark", () => {
    expect(deriveStageStatus("purple", [])).toBeNull();
  });
});

describe("the product status rule — which risks raise an alarm", () => {
  it.each([
    ["impact", { impact: null, mitigation: "Escalate" }],
    ["mitigation", { impact: "Delivery slips", mitigation: null }],
    ["both details", { impact: null, mitigation: null }],
    ["a filled mitigation", { impact: "Delivery slips", mitigation: "  " }],
    ["a description", { ...DETAILS, risk: " " }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("a risk without %s raises none", (_detail, details) => {
    expect(statusWith(details)).toBe("green");
    expect(statusWith(details, "at-risk")).toBe("green");
  });

  it("a complete risk raises its own severity", () => {
    expect(statusWith(DETAILS)).toBe("red");
    expect(statusWith(DETAILS, "at-risk")).toBe("yellow");
  });

  it("a complete risk of another stage, product or an activity raises none", () => {
    expect(statusWith({ ...DETAILS, stageNames: ["Pilot"] })).toBe("green");
    expect(statusWith({ ...DETAILS, projectId: statusRuleProductId(1) })).toBe("green");
    expect(statusWith({ ...DETAILS, projectId: null })).toBe("green");
  });
});

describe("the product status rule — published weeks", () => {
  it("keeps an explicit empty activity signal distinct from a live green mark", () => {
    const activity = { status: "green", derivedStatus: null } as const;
    expect(activityStatusIn(activity, true)).toBeNull();
    expect(activityStatusIn(activity, false)).toBe("green");
  });

  const stage = { stageName: STATUS_RULE_STAGE, status: "green" };

  it("shows the published stage status, an empty one included, whatever the rule says", () => {
    expect(stageStatusIn({ status: "green", frozenStatus: "red" }, [])).toBe("red");
    expect(stageStatusIn({ status: "green", frozenStatus: null }, [])).toBeNull();
  });

  it("answers by the rule for a stage without a published status", () => {
    expect(stageStatusIn({ status: "red" }, [])).toBeNull();
    expect(stageStatusIn({ status: "green" }, [])).toBe("green");
    expect(stageStatusIn({ status: "green" }, [{ severity: "blocked" }])).toBe("red");
  });

  it("keeps the published status and discloses the one no risk explains", () => {
    expect(
      productStatusIn(
        { statusesFrozen: true, risks: [] },
        { projectId: PRODUCT_ID, trafficLight: "red", ownedStages: [stage] },
      ),
    ).toEqual({ status: "red", unbackedMark: "red" });
  });

  it("discloses a stage mark without a risk under a green published status", () => {
    expect(
      productStatusIn(
        { statusesFrozen: true, risks: [] },
        {
          projectId: PRODUCT_ID,
          trafficLight: "green",
          ownedStages: [{ stageName: STATUS_RULE_STAGE, status: "red" }],
        },
      ),
    ).toEqual({ status: "green", unbackedMark: "red" });
  });

  it("adds no note to a published status that a risk explains", () => {
    const risks = [
      {
        projectId: PRODUCT_ID,
        severity: "blocked" as const,
        stageNames: [STATUS_RULE_STAGE],
        ...DETAILS,
      },
    ];
    expect(
      productStatusIn(
        { statusesFrozen: true, risks },
        { projectId: PRODUCT_ID, trafficLight: "red", ownedStages: [stage] },
      ),
    ).toEqual({ status: "red", unbackedMark: null });
  });
});

describe("report objects without configured stages", () => {
  const object = {
    projectId: PRODUCT_ID,
    trafficLight: "red" as const,
    ownedStages: [],
    stageSet: [],
  };
  const risk = { projectId: PRODUCT_ID, severity: "at-risk" as const, ...DETAILS };

  it.each(["red", "yellow"] as const)(
    "discloses an old %s mark without counting incomplete or unrelated risks",
    (trafficLight) => {
      const marked = { ...object, trafficLight };
      const risks = [
        { ...risk, mitigation: null },
        { ...risk, impact: " " },
        { ...risk, risk: "" },
        { ...risk, projectId: statusRuleProductId(1) },
      ];
      const expected = { status: null, unbackedMark: trafficLight };
      expect(deriveProductStatus(marked, [])).toEqual(expected);
      expect(productStatusIn({ risks }, marked)).toEqual(expected);
      expect(deriveProductStatus(marked, [risk])).toEqual({
        status: "yellow",
        unbackedMark: null,
      });
    },
  );

  it("uses the worst complete risk and keeps explicit confirmation without risks", () => {
    expect(deriveProductStatus(object, [risk]).status).toBe("yellow");
    expect(
      deriveProductStatus({ ...object, trafficLight: null }, [
        risk,
        { ...risk, severity: "blocked" },
      ]).status,
    ).toBe("red");
    expect(deriveProductStatus({ ...object, trafficLight: "green" }, [])).toEqual({
      status: "green",
      unbackedMark: null,
    });
    expect(deriveProductStatus({ ...object, trafficLight: null }, [])).toEqual({
      status: null,
      unbackedMark: null,
    });
  });

  it("distinguishes an absent mark from the risk signal and preserves the publication", () => {
    const cleared = { ...object, reportedStatus: null };
    expect(productStatusIn({ risks: [] }, cleared)).toEqual({ status: null, unbackedMark: null });
    expect(productStatusIn({ risks: [], statusesFrozen: true }, cleared)).toEqual({
      status: "red",
      unbackedMark: "red",
    });
    const marked = { ...object, trafficLight: null, reportedStatus: "red" as const };
    expect(productStatusIn({ risks: [risk] }, marked)).toEqual({
      status: "yellow",
      unbackedMark: null,
    });
  });

  it("keeps a frozen signal and identifies a missing blocker", () => {
    expect(productStatusIn({ risks: [], statusesFrozen: true }, object)).toEqual({
      status: "red",
      unbackedMark: "red",
    });
  });

  it("does not treat another reporter's stage as absence of stages", () => {
    expect(
      deriveProductStatus({ ...object, stageSet: [{ stageName: "Design" }], trafficLight: null }, [
        risk,
      ]).status,
    ).toBeNull();
  });
});

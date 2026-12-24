import {
  STATUS_RULE_CASES,
  statusRuleProductId,
  statusRuleSection,
} from "@weeklyreport/shared/test-utils";
import { describe, expect, it } from "vitest";

import { productSignals } from "./my-history.js";

describe("the lead's history and the product status rule", () => {
  it("answers as every other surface does for the shared data set", () => {
    const { productLights, markedWithoutRiskCount } = productSignals(statusRuleSection());

    expect(productLights).toEqual(
      STATUS_RULE_CASES.map(({ status }, index) => ({
        projectId: statusRuleProductId(index),
        status,
      })),
    );
    expect(markedWithoutRiskCount).toBe(
      STATUS_RULE_CASES.filter(({ unbackedMark }) => unbackedMark !== null).length,
    );
  });
});

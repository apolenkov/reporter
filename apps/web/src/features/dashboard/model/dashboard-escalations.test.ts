import { describe, expect, it } from "vitest";

import { escalationToBlockedItem } from "./dashboard-escalations";

const FIRST_PRODUCT_ID = "10000000-0000-4000-8000-000000000001";
const AUTHOR_ID = "10000000-0000-4000-8000-000000000003";

describe("escalationToBlockedItem", () => {
  it("maps an escalation without synthesizing a persisted-looking id", () => {
    const item = escalationToBlockedItem({
      type: "blocked",
      productId: FIRST_PRODUCT_ID,
      productName: "Analytics",
      stageName: "Development",
      authorId: AUTHOR_ID,
      leadName: "Bob Lead",
      description: "ETL memory leak",
    });

    expect(item).toEqual({
      productId: FIRST_PRODUCT_ID,
      authorId: AUTHOR_ID,
      severity: "blocked",
      product: "Analytics",
      stage: "Development",
      assignee: "Bob L.",
      description: "ETL memory leak",
    });
    // Product/author identities are real; an escalation record id is not.
    expect("id" in item).toBe(false);
  });
});

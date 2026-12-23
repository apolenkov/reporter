import { describe, expect, it } from "vitest";

import { ADMIN_RECORD_CHANGED_MESSAGE, nextUpdatedAt } from "./admin-record-changed.js";

describe("admin record version", () => {
  it("advances strictly past the expected version even in the same millisecond", () => {
    const expected = new Date(1000);

    expect(nextUpdatedAt(expected, 1000).getTime()).toBe(1001);
    expect(nextUpdatedAt(expected, 5000).getTime()).toBe(5000);
  });

  it("keeps the stable conflict message the web matches", () => {
    expect(ADMIN_RECORD_CHANGED_MESSAGE).toBe(
      "This record was changed by another administrator. Load the latest data and try again.",
    );
  });
});

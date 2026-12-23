import { describe, expect, it } from "vitest";

import { omitProperties } from "./omit-properties.js";

describe("omitProperties", () => {
  it("drops the named properties and keeps the rest, undefined values included", () => {
    const value = { id: "a", note: undefined, secret: "s", token: "t" };

    expect(omitProperties(value, ["secret", "token"])).toStrictEqual({ id: "a", note: undefined });
  });

  it("leaves the source object as it was", () => {
    const value = { id: "a", secret: "s" };

    omitProperties(value, ["secret"]);

    expect(value).toStrictEqual({ id: "a", secret: "s" });
  });
});

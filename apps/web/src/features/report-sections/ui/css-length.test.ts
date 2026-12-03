import { describe, expect, it } from "vitest";

import { cssLengthToPx } from "./css-length";

describe("cssLengthToPx", () => {
  it("keeps pixel and unitless lengths", () => {
    expect(cssLengthToPx("66px", 16)).toBe(66);
    expect(cssLengthToPx(" 66.5px ", 16)).toBe(66.5);
    expect(cssLengthToPx("0", 16)).toBe(0);
    expect(cssLengthToPx("66PX", 16)).toBe(66);
    expect(cssLengthToPx("4.125REM", 16)).toBe(66);
  });

  it("scales rem by the root font size", () => {
    expect(cssLengthToPx("4.125rem", 16)).toBe(66);
    expect(cssLengthToPx("4.125rem", 20)).toBe(82.5);
  });

  it("rejects empty and unsupported values", () => {
    expect(cssLengthToPx("", 16)).toBeNull();
    expect(cssLengthToPx("5vh", 16)).toBeNull();
    expect(cssLengthToPx("calc(1rem + 2px)", 16)).toBeNull();
  });
});

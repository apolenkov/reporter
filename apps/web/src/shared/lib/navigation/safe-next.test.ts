import { describe, expect, it } from "vitest";

import { sanitizeNext } from "./safe-next";

const FALLBACK = "/head/dashboard";

describe("sanitizeNext — same-origin redirect validation", () => {
  it("accepts a same-origin relative path", () => {
    expect(sanitizeNext("/reporter/report", FALLBACK)).toBe("/reporter/report");
  });

  it("preserves the query string and hash of a same-origin path", () => {
    expect(sanitizeNext("/admin?tab=products#top", FALLBACK)).toBe("/admin?tab=products#top");
  });

  it("keeps tab parameters, an encoded value of a query included", () => {
    const path = "/reports/trends?tab=risks&q=a%2Fb";
    expect(sanitizeNext(path, FALLBACK)).toBe(path);
  });

  it.each([
    "/%2F%2Fother.example.test",
    "/%2f%2fother.example.test",
    "/%5Cother.example.test",
    "/%252F%252Fother.example.test",
    "https://app.invalid/reports",
    "reports/latest",
    "javascript:alert(1)",
    "%2F%2Fother.example.test",
  ])("accepts only a plain path of the application: %s", (candidate) => {
    expect(sanitizeNext(candidate, FALLBACK)).toBe(FALLBACK);
  });

  it("rejects the backslash bypass (slash then backslash)", () => {
    expect(sanitizeNext(String.raw`/\other.example.test`, FALLBACK)).toBe(FALLBACK);
  });

  it("rejects the scheme-relative bypass //other.example.test", () => {
    expect(sanitizeNext("//other.example.test", FALLBACK)).toBe(FALLBACK);
  });

  it.each([
    "/.//other.example.test",
    "/%2e//other.example.test",
    "/%2E%2E//other.example.test",
    String.raw`/./\other.example.test`,
    String.raw`/.\/other.example.test`,
    "/a/../..//other.example.test",
  ])("rejects the dot-segment normalization bypass %s", (candidate) => {
    expect(sanitizeNext(candidate, FALLBACK)).toBe(FALLBACK);
  });

  it("rejects an absolute off-origin URL", () => {
    expect(sanitizeNext("https://other.example.test", FALLBACK)).toBe(FALLBACK);
  });

  it("rejects a leading-backslash target", () => {
    expect(sanitizeNext(String.raw`\other.example.test`, FALLBACK)).toBe(FALLBACK);
  });

  it("falls back when the target is empty or absent", () => {
    expect(sanitizeNext("", FALLBACK)).toBe(FALLBACK);
    expect(sanitizeNext(null, FALLBACK)).toBe(FALLBACK);
  });
});

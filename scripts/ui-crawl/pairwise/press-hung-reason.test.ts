/// <reference lib="dom" />
// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { testContext } from "../states/test-context.fixture.ts";
import { hung } from "./press.ts";
import type { ProbedControl } from "./probe.ts";

const target = {
  key: "/fixture",
  url: "http://127.0.0.1:50123/fixture",
  shotBase: "fixture",
};
const control = { name: "shared alpha: inspect status", tag: "button" } as ProbedControl;

// a cause whose first line is empty must not erase the press-hung diagnostic.
describe("press hung reason", () => {
  it.each([
    ["empty cause", "", "press failed without a message"],
    ["empty leading line", "\nnavigation timed out", "navigation timed out"],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("keeps a diagnostic for an %s", (_name, cause, expected) => {
    const ctx = testContext();
    const step = hung(ctx, target, { control, cause });
    expect(step.reason).toBe(expected);
    expect(ctx.findings.at(-1)?.detail).toBe(`shared alpha: inspect status: ${expected}`);
  });

  it("keeps the first line of a normal multi-line cause", () => {
    const step = hung(testContext(), target, { control, cause: "PRIMARY timeout\nstack" });
    expect(step.reason).toBe("PRIMARY timeout");
  });
});

import { expect, it } from "vitest";

import { readDuration } from "../../../../deploy/tester-kit/load/duration.ts";

it.each(["30s", "1m30s", "1d", "1000"])("passes %s unchanged to k6", (duration) => {
  expect(readDuration(duration)).toBe(duration);
});

it.each([undefined, ""])("uses the default for DURATION=%s", (duration) => {
  expect(readDuration(duration)).toBe("3m");
});

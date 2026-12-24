import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

const SOURCE_ROOT = path.resolve(import.meta.dirname, "../../../..");

// A server page reaches these modules through the feature indexes. Without the
// directive the page does not compile, and no unit test notices it.
it("marks every module that creates a React context as a client one", () => {
  const unmarked = readdirSync(SOURCE_ROOT, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/u.test(file) && !/\.(?:test|fixtures)\./u.test(file))
    .filter((file) => {
      const source = readFileSync(path.join(SOURCE_ROOT, file), "utf8");
      return /\bcreateContext[<(]/u.test(source) && !source.split("\n").includes('"use client";');
    });

  expect(unmarked).toEqual([]);
});

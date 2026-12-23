// @vitest-environment node

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const WEB = join(import.meta.dirname, "..");
const { sideEffects } = JSON.parse(readFileSync(join(WEB, "package.json"), "utf8")) as {
  sideEffects: readonly string[];
};

const EFFECT_IMPORT = /(?:^import |\b(?:await|void) import\()"(\.[^"\n]+)"\)?;$/gmu;

const sources = [
  "instrumentation-client.ts",
  ...readdirSync(join(WEB, "src"), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/u.test(file) && !/\.(?:test|fixtures)\.tsx?$/u.test(file))
    .map((file) => join("src", file)),
];

/** Own files that a module loads only for what they do: `import "./file"` or `await import("./file")`. */
const loadedForEffect = sources.flatMap((source) =>
  [...readFileSync(join(WEB, source), "utf8").matchAll(EFFECT_IMPORT)]
    .map(([, target = ""]) => join(WEB, dirname(source), target))
    .filter((target) => !target.endsWith(".css"))
    .map(
      (target) =>
        [target, `${target}.ts`, `${target}.tsx`].find(
          (file) => /\.tsx?$/u.test(file) && existsSync(file),
        ) ?? target,
    )
    .map((file) => `./${relative(WEB, file)}`),
);

describe("side effects of the web package", () => {
  it("lists every module that is imported only for its effect, so the bundler keeps it", () => {
    expect(loadedForEffect).toContain("./src/i18n/messages.ts");
    expect(loadedForEffect).toContain("./sentry.server.config.ts");
    expect(loadedForEffect.filter((file) => !sideEffects.includes(file))).toEqual([]);
  });

  it("lists only files that exist", () => {
    const files = sideEffects.filter((entry) => !entry.includes("*"));
    expect(files.filter((file) => !existsSync(join(WEB, file)))).toEqual([]);
  });
});

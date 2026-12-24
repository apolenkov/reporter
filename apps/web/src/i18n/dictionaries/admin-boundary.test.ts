// @vitest-environment node
// A page outside /admin holds no administration texts, so code there must not ask for them.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { messages as adminMessages } from "./ru-admin";

const SRC = resolve(import.meta.dirname, "../..");

/** Screens that only /admin shows. A file a page outside /admin imports does not belong here. */
const ADMIN_ONLY = [
  "app/(app)/admin/",
  "features/admin/",
  "features/organization/",
  "features/period/ui/periods-action-icon-row/",
  "features/period/ui/periods-tab/periods-tab.tsx",
  "features/period/ui/report-history-toolbar/settings-periods-field-controls.tsx",
  "features/period/ui/settings-periods-fields-base/settings-periods-fields-base.tsx",
  "features/period/ui/settings-periods-fields-base/settings-periods-fields-cycle.tsx",
  "features/period/ui/settings-periods-fields-base/settings-periods-sub-tab.tsx",
  "shared/ui/feedback/admin-states/",
];
const DICTIONARIES = "i18n/dictionaries/";
const NAMESPACES = new RegExp(String.raw`\b(?:${Object.keys(adminMessages).join("|")})\b`, "u");
const IMPORTS = /(?:import|export)\s+(?!type\b)\{([^}]*)\}\s+from\s+"(\.[^"]+)"/gu;

const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(
  (file) => /\.tsx?$/u.test(file) && !/\.test[.-]|\.d\.ts$|(^|\/)(tests|test-utils)\//u.test(file),
);
const texts = new Map(sources.map((file) => [file, readFileSync(join(SRC, file), "utf8")]));

const isAdminOnly = (file: string): boolean => ADMIN_ONLY.some((place) => file.startsWith(place));
const outside = sources.filter((file) => !isAdminOnly(file) && !file.startsWith(DICTIONARIES));

function moduleOf(file: string, specifier: string): string | undefined {
  const path = join(dirname(file), specifier);
  return [`${path}.tsx`, `${path}.ts`, `${path}/index.ts`].find((name) => texts.has(name));
}

/** The file that defines the name: a folder index only passes it on. */
function originOf(file: string, name: string): string {
  for (const [, names = "", specifier = ""] of (texts.get(file) ?? "").matchAll(IMPORTS)) {
    const passed = names.split(",").map((part) => part.trim().split(" as ").at(-1));
    const next = file.endsWith("/index.ts") && passed.includes(name) && moduleOf(file, specifier);
    if (next) return originOf(next, name);
  }
  return file;
}

function adminImports(file: string): readonly string[] {
  return [...(texts.get(file) ?? "").matchAll(IMPORTS)].flatMap(
    ([, names = "", specifier = ""]) => {
      const target = moduleOf(file, specifier);
      if (target === undefined) return [];
      return names
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part !== "" && !part.startsWith("type "))
        .map((part) => originOf(target, part.split(" as ")[0] ?? part))
        .filter((origin) => isAdminOnly(origin) && NAMESPACES.test(texts.get(origin) ?? ""));
    },
  );
}

describe("administration texts", () => {
  it("are asked for only by the screens of /admin", () => {
    expect(outside.filter((file) => NAMESPACES.test(texts.get(file) ?? ""))).toEqual([]);
  });

  it("are not reached through an import of an /admin screen", () => {
    const reached = outside
      .filter((file) => !file.endsWith("/index.ts"))
      .flatMap((file) => adminImports(file).map((origin) => `${file} -> ${origin}`));
    expect(reached).toEqual([]);
  });

  it("follow a screen passed on by a folder index", () => {
    expect(originOf("features/period/index.ts", "PeriodsTab")).toBe(
      "features/period/ui/periods-tab/periods-tab.tsx",
    );
  });
});

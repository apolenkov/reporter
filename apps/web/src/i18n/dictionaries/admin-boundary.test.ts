// @vitest-environment node
// A page outside /admin holds no administration texts, so code there must not ask for them.

import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

const SRC = resolve(import.meta.dirname, "../..");

/** Screens that only /admin shows. A file a page outside /admin imports does not belong here. */
const ADMIN_ONLY = [
  "app/(app)/admin/",
  "features/admin/",
  "features/organization/",
  "features/period/ui/periods-action-icon-row/",
  "features/period/ui/periods-tab/periods-tab.tsx",
  "features/period/ui/report-history-toolbar/settings-periods-field-controls.tsx",
  "features/period/ui/settings-periods-fields-base/",
  "shared/ui/feedback/admin-states/",
  "i18n/dictionaries/",
];

const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(
  (file) => /\.tsx?$/u.test(file) && !/\.test\.|\.d\.ts$|(^|\/)(tests|test-utils)\//u.test(file),
);

describe("administration texts", () => {
  it("are asked for only by the screens of /admin", () => {
    const outside = sources.filter(
      (file) =>
        !ADMIN_ONLY.some((place) => file.startsWith(place)) &&
        /\badmin(Ai|Core|Ops|Org|Period)\b/u.test(readFileSync(join(SRC, file), "utf8")),
    );
    expect(outside).toEqual([]);
  });
});

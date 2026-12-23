import { join, resolve } from "node:path";

import type { Linter } from "eslint";
import tailwind from "eslint-plugin-better-tailwindcss";

import { TEST_CONTOUR_IGNORES } from "../test-contours.ts";
import { STYLESHEET_CLASSES, STYLESHEET_HASH, STYLESHEET_PROPERTIES } from "./stylesheets.ts";

const repository = resolve(import.meta.dirname, "../..");
const CLASS_ATTRIBUTE = "^[a-z][A-Za-z]*ClassName$";
const CLASS_CONSTANT = "^\\w*(?:CLASS(?:ES|_?NAMES?)?|[Cc]lass(?:es|Names?)?)$";
const classStrings = [{ type: "strings" }, { type: "objectValues" }];

/**
 * Raw colours and px sizes outside class strings. The print page is paper, outside the themed and
 * scalable app surface, as the print stylesheet is for stylelint.
 */
export const rawDesignValueConfig: Linter.Config = {
  files: ["apps/web/src/**/*.{ts,tsx}", "packages/ui/src/**/*.{ts,tsx}"],
  ignores: [...TEST_CONTOUR_IGNORES, "apps/web/src/app/print/**"],
  rules: { "weeklyreport/raw-design-values": "error" },
};

/** A class or a custom property nobody defines renders as nothing, so both are lint errors. */
export const designConfig: Linter.Config = {
  files: ["apps/web/src/**/*.{ts,tsx}", "packages/ui/src/**/*.{ts,tsx}"],
  ignores: [...TEST_CONTOUR_IGNORES],
  plugins: { "better-tailwindcss": tailwind },
  settings: {
    stylesheets: STYLESHEET_HASH,
    "better-tailwindcss": {
      cwd: join(repository, "apps/web"),
      entryPoint: "src/styles/app.css",
      messageStyle: "raw",
      selectors: {
        extends: [
          { kind: "attribute", name: CLASS_ATTRIBUTE },
          { kind: "attribute", name: CLASS_ATTRIBUTE, match: classStrings },
          { kind: "variable", name: CLASS_CONSTANT },
          { kind: "variable", name: CLASS_CONSTANT, match: classStrings },
        ],
      },
    },
  },
  rules: {
    "better-tailwindcss/no-unknown-classes": [
      "error",
      { ignore: [`^(?:${STYLESHEET_CLASSES.join("|")})$`] },
    ],
    "weeklyreport/known-custom-properties": ["error", [...STYLESHEET_PROPERTIES]],
  },
};

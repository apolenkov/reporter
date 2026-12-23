import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repository = resolve(import.meta.dirname, "../..");
const byName = (left: string, right: string): number => left.localeCompare(right, "en");

const read = (file: string): string => readFileSync(join(repository, file), "utf8");

// Every stylesheet the web application compiles and the inline sheet of the print page.
const ownSources = [
  ...globSync("{apps/web,packages/ui}/src/**/*.css", { cwd: repository }).toSorted(byName),
  "apps/web/src/app/print/[reportId]/print-report-sections/print-report-styles.tsx",
].map(read);

// Tailwind's default scales are available to the application; its default palette bypasses the tokens.
const tailwindTheme = read("apps/web/node_modules/tailwindcss/theme.css").replaceAll(
  /--color-[\w-]+\s*:[^;]*;/gu,
  "",
);
const sources = [...ownSources, tailwindTheme];

const namesIn = (css: string, pattern: RegExp): readonly string[] =>
  [
    ...css.replaceAll(/\/\*[\s\S]*?\*\/|@import[^;]*;|url\([^)]*\)/gu, "").matchAll(pattern),
  ].flatMap(([, name]) => name ?? []);

const collect = (pattern: RegExp): readonly string[] =>
  [...new Set(sources.flatMap((css) => namesIn(css, pattern)))].toSorted(byName);

/** Custom properties a stylesheet declares, directly or through `@property`. */
export const STYLESHEET_PROPERTIES = collect(/(?:@property\s+|[{;\s])(--[\w-]+)\s*[:{]/gu);

/** Class names a stylesheet gives a meaning besides the Tailwind utilities. */
export const STYLESHEET_CLASSES = collect(/\.([a-z][\w-]*)/gu);

/** Part of the lint configuration, so an edited stylesheet drops the cached lint results. */
export const STYLESHEET_HASH = createHash("sha256").update(sources.join("\n")).digest("hex");

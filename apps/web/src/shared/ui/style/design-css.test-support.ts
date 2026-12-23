import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import postcss from "postcss";
import { compile } from "tailwindcss";

export const WEB_SRC = path.resolve(import.meta.dirname, "../../..");
export const UI_SRC = path.resolve(WEB_SRC, "../../../packages/ui/src");
export const APP_CSS = path.join(WEB_SRC, "styles/app.css");
export const PRINT_CSS = path.join(WEB_SRC, "styles/print.css");
const TAILWIND_CSS = createRequire(import.meta.url).resolve("tailwindcss/index.css");

function themeTokens(): ReadonlyMap<string, string> {
  const tokens = new Map<string, string>();
  const root = postcss.parse(readFileSync(path.join(UI_SRC, "styles/theme.css"), "utf8"));
  root.walkDecls(/^--/u, ({ prop, value }) => {
    if (!tokens.has(prop)) tokens.set(prop, value);
  });
  return tokens;
}

export const tokens = themeTokens();

export function token(name: string): string {
  const value = tokens.get(name);
  if (value === undefined) throw new Error(`Missing theme token ${name}`);
  return value;
}

function depthAfter(char: string, previous: number): number {
  if (char === "(") return previous + 1;
  if (char === ")") return previous - 1;
  return previous;
}

function topLevelCommaIndex(inner: string): number {
  const depths = Array.from(inner).reduce<number[]>((acc, char) => {
    const previous = acc.at(-1) ?? 0;
    if (char === "," && previous === 0) return [...acc, -1];
    return [...acc, depthAfter(char, previous)];
  }, []);
  return depths.indexOf(-1);
}

/** Splits a light-dark() token into its light and dark halves. */
export function lightDarkValues(value: string): readonly [string, string] | undefined {
  const trimmed = value.trim();
  const prefix = "light-dark(";
  if (!trimmed.startsWith(prefix) || !trimmed.endsWith(")")) return undefined;
  const inner = trimmed.slice(prefix.length, -1);
  const comma = topLevelCommaIndex(inner);
  if (comma === -1) return undefined;
  return [inner.slice(0, comma).trim(), inner.slice(comma + 1).trim()];
}

/** Reads the light half of a token, keeping old single-value tokens as they are. */
export function lightValue(value: string): string {
  return lightDarkValues(value)?.[0] ?? value;
}

export async function compileApp(classes: string[]): Promise<string> {
  const compiler = await compile(readFileSync(APP_CSS, "utf8"), {
    base: path.dirname(APP_CSS),
    loadStylesheet: (id, base) => {
      const packaged: Record<string, string> = {
        tailwindcss: TAILWIND_CSS,
        "@weeklyreport/ui/styles/globals.css": path.join(UI_SRC, "styles/globals.css"),
      };
      const file = packaged[id] ?? path.resolve(base, id);
      return Promise.resolve({
        path: file,
        base: path.dirname(file),
        content: readFileSync(file, "utf8"),
      });
    },
  });
  return compiler.build(classes);
}

export function sources(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(?:css|tsx?)$/u.test(name) && !/\.test\.tsx?$/u.test(name))
    .map((name) => path.join(directory, name));
}

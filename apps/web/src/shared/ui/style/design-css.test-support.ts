import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import postcss from "postcss";
import { compile } from "tailwindcss";

export const WEB_SRC = path.resolve(import.meta.dirname, "../../..");
export const UI_SRC = path.resolve(WEB_SRC, "../../../packages/ui/src");
export const APP_CSS = path.join(WEB_SRC, "styles/app.css");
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

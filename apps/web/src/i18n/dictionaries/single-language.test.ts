// @vitest-environment node
// The browser holds one dictionary at a time, and not before the provider has loaded it.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

const SRC = resolve(import.meta.dirname, "../..");
const realm = globalThis as { weeklyreportDictionaries?: unknown };

/** Server code: the only places that may hold both languages. */
const BOTH_LANGUAGES = [
  "app/auth/error/page.tsx",
  "app/layout.tsx",
  "app/not-found.tsx",
  "app/print/[reportId]/page.tsx",
  "i18n/request.ts",
  "shared/server/organization/page-metadata.ts",
];

const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(
  (file) => /\.tsx?$/u.test(file) && !/\.test\.|\.d\.ts$|(^|\/)(tests|test-utils)\//u.test(file),
);

async function translatesOnImport(file: string): Promise<boolean> {
  try {
    await import(/* @vite-ignore */ join(SRC, file));
    return false;
  } catch (error) {
    return String(error).includes("no dictionary is loaded");
  }
}

describe("one language in the browser", () => {
  const registered = realm.weeklyreportDictionaries;
  afterEach(() => {
    realm.weeklyreportDictionaries = registered;
  });

  it("imports both dictionaries only in server entry points", () => {
    const importers = sources.filter((file) =>
      /^import (?!type)[^;]*?"(\.\.?\/)+(i18n\/)?(messages|dictionaries\/(ru|en)(-admin)?)";/mu.test(
        readFileSync(join(SRC, file), "utf8"),
      ),
    );
    expect(importers.filter((file) => file !== "i18n/messages.ts").sort()).toEqual(BOTH_LANGUAGES);
  });

  it("keeps a failed load, so a render does not ask for the chunk without end", async () => {
    realm.weeklyreportDictionaries = undefined;
    vi.resetModules();
    vi.doMock("./ru", () => {
      throw new Error("offline");
    });
    const { forgetFailedLoad, loadMessages } = await import("./registry");
    const failed = loadMessages("ru");
    await expect(failed).rejects.toThrow();
    expect(loadMessages("ru")).toBe(failed);
    forgetFailedLoad();
    const again = loadMessages("ru");
    expect(again).not.toBe(failed);
    await expect(again).rejects.toThrow();
    vi.doUnmock("./ru");
  });

  it("translates nothing while a module is being imported", async () => {
    realm.weeklyreportDictionaries = undefined;
    vi.resetModules();
    const failed: string[] = [];
    const lazy = sources.filter(
      (file) =>
        ![...BOTH_LANGUAGES, "i18n/messages.ts"].includes(file) &&
        !file.includes("instrumentation"),
    );
    for (const file of lazy) {
      if (await translatesOnImport(file)) failed.push(relative(SRC, join(SRC, file)));
    }
    expect(failed).toEqual([]);
  }, 60_000);
});

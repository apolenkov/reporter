// @vitest-environment node

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { dictionaryMarkers, measure } from "./check-page-weight";

const ROOM = { routeKb: 100, dictionaryKb: 100, adminDictionaryKb: 100 };
const markers = dictionaryMarkers();
const temporary: string[] = [];

/** A build output with one route that loads the root chunk and the page chunk. */
function build(chunks: Readonly<Record<string, string>>, pageChunk = "static/chunks/page.js") {
  const dist = mkdtempSync(join(tmpdir(), "page-weight-"));
  temporary.push(dist);
  const files = {
    "build-manifest.json": JSON.stringify({ rootMainFiles: ["static/chunks/root.js"] }),
    "server/app/admin/page_client-reference-manifest.js": `globalThis.__RSC_MANIFEST["/admin/page"]=${JSON.stringify(
      { clientModules: { "page.tsx": { chunks: ["1", pageChunk] } } },
    )};`,
    "static/chunks/root.js": "root",
    "static/chunks/page.js": "page",
    ...chunks,
  };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dist, name)), { recursive: true });
    writeFileSync(join(dist, name), text);
  }
  return { dist, markers };
}

const json = (locale: string, name: string) =>
  readFileSync(join(import.meta.dirname, "../src/i18n/messages", locale, `${name}.json`), "utf8");
const ruText = `JSON.parse('${json("ru", "nav")}')`;
const enText = `JSON.parse('${json("en", "nav")}')`;
const ruAdmin = `JSON.parse('${json("ru", "admin-org")}')`;
const enAdmin = `JSON.parse('${json("en", "admin-org")}')`;
const apart = {
  "static/chunks/ru.js": ruText,
  "static/chunks/en.js": enText,
  "static/chunks/ru-admin.js": ruAdmin,
  "static/chunks/en-admin.js": enAdmin,
};

describe("page weight budget", () => {
  afterEach(() => {
    for (const dist of temporary.splice(0)) rmSync(dist, { recursive: true, force: true });
  });

  it("passes when each language is a chunk of its own, loaded on demand", () => {
    const { routes, problems } = measure(build(apart), ROOM);
    expect([...routes.keys()]).toEqual(["/admin"]);
    expect(problems).toEqual([]);
  });

  it("fails a route and a dictionary over budget", () => {
    const none = { routeKb: 0, dictionaryKb: 0, adminDictionaryKb: 0 };
    const { problems } = measure(build(apart), none);
    expect(problems).toEqual([
      expect.stringMatching(/^route \/admin: /u),
      expect.stringMatching(/^dictionary ru: /u),
      expect.stringMatching(/^dictionary en: /u),
      expect.stringMatching(/^dictionary ru admin: /u),
      expect.stringMatching(/^dictionary en admin: /u),
    ]);
  });

  it("holds the administration texts to a budget of their own", () => {
    const { problems } = measure(build(apart), { ...ROOM, adminDictionaryKb: 0 });
    expect(problems).toEqual([
      expect.stringMatching(/^dictionary ru admin: .* budget 0 KB$/u),
      expect.stringMatching(/^dictionary en admin: .* budget 0 KB$/u),
    ]);
  });

  it("fails both languages in one chunk", () => {
    const both = {
      "static/chunks/i18n.js": `${ruText} ${enText}`,
      "static/chunks/admin.js": `${ruAdmin} ${enAdmin}`,
    };
    expect(measure(build(both), ROOM).problems).toEqual([
      "static/chunks/i18n.js holds both dictionaries",
      "static/chunks/admin.js holds both dictionaries",
    ]);
  });

  it("fails a dictionary that ships with the page, also under a deployment query", () => {
    expect(measure(build(apart, "static/chunks/ru.js?dpl=abc"), ROOM).problems).toEqual([
      "static/chunks/ru.js ships with the page",
    ]);
  });

  it.each([
    ["a short Russian text", 'let t={cancel:"Отмена"}'],
    [
      "an English text with escaped quotes",
      String.raw`JSON.parse('{"a":"Change this user\'s group?"}')`,
    ],
  ])("fails %s in a page chunk of a dynamic route", (_, leak) => {
    const leaked = { ...apart, "static/chunks/app/[id]/page.js": leak };
    expect(measure(build(leaked, "static/chunks/app/%5Bid%5D/page.js"), ROOM).problems).toEqual([
      "static/chunks/app/[id]/page.js ships with the page",
    ]);
  });

  it("accepts a server refusal that a page looks up by its English sentence", () => {
    const table = { ...apart, "static/chunks/page.js": '{"No active period.":"noActivePeriod"}' };
    expect(measure(build(table), ROOM).problems).toEqual([]);
  });

  it("fails a build without a dictionary chunk", () => {
    expect(measure(build({}), ROOM).problems).toEqual([
      "no chunk holds the ru dictionary",
      "no chunk holds the en dictionary",
      "no chunk holds the ru admin dictionary",
      "no chunk holds the en admin dictionary",
    ]);
  });
});

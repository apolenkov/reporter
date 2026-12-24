// The page weight budget, checked on the output of `next build`: the client JavaScript of every route and each
// dictionary chunk a reader downloads, both gzipped. Raising a number here is a decision to record in the change.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

interface Budget {
  readonly routeKb: number;
  readonly dictionaryKb: number;
  /** The administration texts, downloaded on /admin only. */
  readonly adminDictionaryKb: number;
}

// Set on 22.12.2026 from a build with one language per page: heaviest route 851 KB, dictionaries 50 and 38 KB.
// Dictionaries raised from 55 on 23.12.2026 for the translated server refusals (change clear-errors-and-leaving).
// The administration texts became a chunk of their own on 24.12.2026 (change admin-texts-load-on-admin), about
// 17 KB in Russian, and the shared one fell from 58 to 42 KB; each budget leaves 10 % of room.
const BUDGET: Budget = { routeKb: 900, dictionaryKb: 46, adminDictionaryKb: 19 };

const BYTES_PER_KB = 1024;
const ADMIN_SUFFIX = " admin";
const ROUTE_MANIFEST = "page_client-reference-manifest.js";

interface Build {
  readonly dist: string;
  /** Texts found in one dictionary only, per language, see `dictionaryTexts`. */
  readonly markers: Readonly<Record<string, readonly string[]>>;
}

interface Weights {
  readonly routes: ReadonlyMap<string, number>;
  readonly dictionaries: ReadonlyMap<string, number>;
  readonly problems: readonly string[];
}

const read = (file: string): string => readFileSync(file, "utf8");

const gzipKb = (dist: string, chunk: string): number =>
  gzipSync(readFileSync(join(dist, chunk))).length / BYTES_PER_KB;

/** A manifest name is URL-encoded (`%5Bid%5D`) and may carry a query (`?dpl=…`); the file on disk has neither. */
const fileName = (chunk: string): string => {
  const query = chunk.indexOf("?");
  return decodeURIComponent(query === -1 ? chunk : chunk.slice(0, query));
};

const sum = (dist: string, chunks: Iterable<string>): number =>
  [...chunks].reduce((total, chunk) => total + gzipKb(dist, chunk), 0);

interface Manifest {
  readonly clientModules: Readonly<Record<string, { readonly chunks: readonly string[] }>>;
}

/** `globalThis.__RSC_MANIFEST["route"]={…};` — the chunk list alternates ids and files. */
function routeChunks(text: string): readonly string[] {
  const json = text.slice(text.indexOf('"]={') + '"]='.length).replace(/;\s*$/u, "");
  const manifest = JSON.parse(json) as Manifest;
  return Object.values(manifest.clientModules).flatMap(({ chunks }) =>
    chunks.map((chunk) => fileName(chunk)).filter((chunk) => chunk.endsWith(".js")),
  );
}

function readRoutes(dist: string): ReadonlyMap<string, ReadonlySet<string>> {
  const root = JSON.parse(read(join(dist, "build-manifest.json"))) as { rootMainFiles: string[] };
  const app = join(dist, "server/app");
  return new Map(
    readdirSync(app, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(ROUTE_MANIFEST))
      .map((file) => [
        `/${file.slice(0, -ROUTE_MANIFEST.length - 1)}`,
        new Set([
          ...root.rootMainFiles.map((chunk) => fileName(chunk)),
          ...routeChunks(read(join(app, file))),
        ]),
      ]),
  );
}

/** A bundler escapes a text once or twice, depending on how it writes the JSON module. */
const withoutEscapes = (code: string): string => code.replaceAll("\\", "");

/** Quotes on both sides, so a text inside a longer one does not count. */
const holdsLiteral = (code: string, text: string): boolean =>
  code.includes(text) && ['"', "'", "`"].some((quote) => code.includes(quote + text + quote));

/** The chunks that hold a dictionary or any text of it, by language. */
function findDictionaries({ dist, markers }: Build): ReadonlyMap<string, readonly string[]> {
  const chunks = readdirSync(join(dist, "static/chunks"), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".js"))
    .map((file) => `static/chunks/${file}`);
  return new Map(
    Object.entries(markers).map(([locale, texts]) => [
      locale,
      chunks.filter((chunk) => {
        const code = withoutEscapes(read(join(dist, chunk)));
        return texts.some((text) => holdsLiteral(code, text));
      }),
    ]),
  );
}

function dictionaryProblems(
  dictionaries: ReadonlyMap<string, readonly string[]>,
  routes: ReadonlyMap<string, ReadonlySet<string>>,
): readonly string[] {
  const all = [...dictionaries.values()].flat();
  const shipped = new Set([...routes.values()].flatMap((chunks) => [...chunks]));
  return [
    ...[...dictionaries]
      .filter(([, chunks]) => chunks.length === 0)
      .map(([locale]) => `no chunk holds the ${locale} dictionary`),
    ...[...new Set(all.filter((chunk, index) => all.indexOf(chunk) !== index))].map(
      (chunk) => `${chunk} holds both dictionaries`,
    ),
    ...all.filter((chunk) => shipped.has(chunk)).map((chunk) => `${chunk} ships with the page`),
  ];
}

export function measure(build: Build, budget: Budget): Weights {
  const routeSets = readRoutes(build.dist);
  const found = findDictionaries(build);
  const routes = new Map([...routeSets].map(([route, chunks]) => [route, sum(build.dist, chunks)]));
  const dictionaries = new Map(
    [...found].map(([locale, chunks]) => [locale, sum(build.dist, chunks)]),
  );
  const over = (kind: string, weights: ReadonlyMap<string, number>, limit: number): string[] =>
    [...weights]
      .filter(([, kb]) => kb > limit)
      .map(([name, kb]) => `${kind} ${name}: ${kb.toFixed(1)} KB gzip, budget ${String(limit)} KB`);
  const problems = [
    ...(routes.size === 0 ? ["no route manifests in the build output"] : []),
    ...dictionaryProblems(found, routeSets),
    ...over("route", routes, budget.routeKb),
    ...[...dictionaries].flatMap(([name, kb]) =>
      over(
        "dictionary",
        new Map([[name, kb]]),
        name.endsWith(ADMIN_SUFFIX) ? budget.adminDictionaryKb : budget.dictionaryKb,
      ),
    ),
  ];
  return { routes, dictionaries, problems };
}

/** Shipped with every page on purpose: the crash screen cannot depend on a dictionary chunk. */
const CRASH_FILE = "crash.json";
/** Words of one language: Cyrillic, or at least two words in Latin letters. */
const WORDS = {
  ru: (text: string) => /\p{Script=Cyrillic}/u.test(text),
  en: (text: string) => text.includes(" ") && (text.match(/[a-z]{2,}/giu) ?? []).length > 1,
} as const;
/** English texts that shared validation and server code hold as well, so they do not point at the dictionary. */
const ALSO_IN_CODE: ReadonlySet<string> = new Set([
  "Text must not contain null bytes",
  "Text must contain visible characters",
  "Section has already been submitted.",
  "A non-viewer user requires an owning group",
  "Provider test queued.",
  "Unknown error",
  "Report sections",
]);

const texts = (value: unknown): readonly string[] =>
  typeof value === "string"
    ? [value]
    : Object.values(value as Readonly<Record<string, unknown>>).flatMap((child) => texts(child));

const SOURCES = resolve(import.meta.dirname, "../src");
/** Tables that find a server refusal by its English sentence, so pages hold that sentence without the dictionary. */
const REFUSAL_TABLES = [
  "shared/lib/errors/server-error-catalog.ts",
  "features/admin/model/mutation-reasons/admin-field-refusal.ts",
  "features/report-sections/model/lead-submit-readiness/report-content.ts",
] as const;
const FOLDER = join(SOURCES, "i18n/messages");
const textsOf = (locale: string, file: string): readonly string[] =>
  texts(JSON.parse(read(join(FOLDER, locale, file))));
type Part = "common" | "admin";

const partOf = (file: string): Part => (file.startsWith("admin-") ? "admin" : "common");

/** The texts of one dictionary part, or of both without one. */
const allTexts = (locale: string, part?: Part): readonly string[] =>
  readdirSync(join(FOLDER, locale))
    .filter((file) => file.endsWith(".json") && file !== CRASH_FILE)
    .filter((file) => part === undefined || partOf(file) === part)
    .flatMap((file) => textsOf(locale, file));

/** Every chunk that must exist, with the texts that find it. */
export const dictionaryMarkers = (): Build["markers"] => ({
  ru: dictionaryTexts("ru", "common"),
  en: dictionaryTexts("en", "common"),
  [`ru${ADMIN_SUFFIX}`]: dictionaryTexts("ru", "admin"),
  [`en${ADMIN_SUFFIX}`]: dictionaryTexts("en", "admin"),
});

/**
 * Every text of a dictionary that a page has no other reason to hold: one leaked key is as wrong as the whole
 * dictionary, and the bundler can cut a JSON module down to one key.
 */
export function dictionaryTexts(locale: "ru" | "en", part: Part): readonly string[] {
  const elsewhere = new Set([
    ...ALSO_IN_CODE,
    ...textsOf(locale, CRASH_FILE),
    ...allTexts(locale === "ru" ? "en" : "ru"),
    ...allTexts(locale, part === "admin" ? "common" : "admin"),
  ]);
  const refusals = REFUSAL_TABLES.map((file) => read(join(SOURCES, file))).join("\n");
  return allTexts(locale, part)
    .filter((text) => WORDS[locale](text) && !elsewhere.has(text) && !holdsLiteral(refusals, text))
    .map((text) => withoutEscapes(JSON.stringify(text).slice(1, -1)));
}

const main = (): void => {
  const webRoot = resolve(import.meta.dirname, "..");
  const distDir = process.env.NEXT_DIST_DIR;
  // An empty NEXT_DIST_DIR means unset here, so `??` would not keep the old meaning.
  const dist = resolve(webRoot, distDir === undefined || distDir === "" ? ".next" : distDir);
  const { routes, dictionaries, problems } = measure(
    { dist, markers: dictionaryMarkers() },
    BUDGET,
  );
  const heaviest = Math.max(0, ...routes.values());
  const sizes = [...dictionaries].map(([locale, kb]) => `${locale} ${kb.toFixed(1)}`).join(", ");
  console.log(`page weight, KB gzip: heaviest route ${heaviest.toFixed(1)}; dictionaries ${sizes}`);
  for (const problem of problems) console.error(`page weight: ${problem}`);
  if (problems.length > 0) process.exitCode = 1;
};

if (process.argv[1]?.endsWith("check-page-weight.ts") === true) main();

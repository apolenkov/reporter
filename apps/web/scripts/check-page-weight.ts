// The page weight budget, checked on the output of `next build`: the client JavaScript of every route and the one
// dictionary a reader downloads, both gzipped. Raising a number here is a decision to record in the change.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

interface Budget {
  readonly routeKb: number;
  readonly dictionaryKb: number;
}

// Set on 22.12.2026 from a build that still had both dictionaries in every page: heaviest route 918 KB.
const BUDGET: Budget = { routeKb: 920, dictionaryKb: 60 };

const BYTES_PER_KB = 1024;
const ROUTE_MANIFEST = "page_client-reference-manifest.js";

interface Build {
  readonly dist: string;
  /** A text found in one dictionary only, per language. */
  readonly markers: Readonly<Record<string, string>>;
}

interface Weights {
  readonly routes: ReadonlyMap<string, number>;
  readonly dictionaries: ReadonlyMap<string, number>;
  readonly problems: readonly string[];
}

const read = (file: string): string => readFileSync(file, "utf8");

const gzipKb = (dist: string, chunk: string): number =>
  gzipSync(readFileSync(join(dist, decodeURIComponent(chunk)))).length / BYTES_PER_KB;

/** Next may append a query (`?dpl=…`) to a chunk name; the file on disk has none. */
const fileName = (chunk: string): string => {
  const query = chunk.indexOf("?");
  return query === -1 ? chunk : chunk.slice(0, query);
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

/** The chunks that hold a dictionary, by language. */
function findDictionaries({ dist, markers }: Build): ReadonlyMap<string, readonly string[]> {
  const chunks = readdirSync(join(dist, "static/chunks"), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".js"))
    .map((file) => `static/chunks/${file}`);
  return new Map(
    Object.entries(markers).map(([locale, marker]) => [
      locale,
      chunks.filter((chunk) => read(join(dist, chunk)).includes(marker)),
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
    ...over("dictionary", dictionaries, budget.dictionaryKb),
  ];
  return { routes, dictionaries, problems };
}

function marker(webRoot: string, locale: string): string {
  const file = join(webRoot, "src/i18n/messages", locale, "common.json");
  return (JSON.parse(read(file)) as { metadata: { description: string } }).metadata.description;
}

const main = (): void => {
  const webRoot = resolve(import.meta.dirname, "..");
  const dist = resolve(webRoot, process.env.NEXT_DIST_DIR || ".next");
  const markers = { ru: marker(webRoot, "ru"), en: marker(webRoot, "en") };
  const { routes, dictionaries, problems } = measure({ dist, markers }, BUDGET);
  const heaviest = Math.max(0, ...routes.values());
  const sizes = [...dictionaries].map(([locale, kb]) => `${locale} ${kb.toFixed(1)}`).join(", ");
  console.log(`page weight, KB gzip: heaviest route ${heaviest.toFixed(1)}; dictionaries ${sizes}`);
  for (const problem of problems) console.error(`page weight: ${problem}`);
  if (problems.length > 0) process.exitCode = 1;
};

if (process.argv[1]?.endsWith("check-page-weight.ts") === true) main();

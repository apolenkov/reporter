// Keeps browser scenarios honest without a browser: every literal with
// Russian letters in e2e/**/*.ts must be a dictionary string, so a scenario
// that waits for renamed or deleted copy fails here in milliseconds instead
// of timing out in a browser run. Test data (persona names, product names,
// typed report text) is not UI copy and is excluded by rule, not by hand.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  dictionaryMatches,
  hasCyrillic,
  normalizeText,
  placeholderCount,
  scanTsStrings,
} from "./ui-strings.js";

const UTF8 = "utf8";
const LOCALES = ["ru", "en"];
const MIN_SEED_FRAGMENT_LENGTH = 20;
const MIN_EMBEDDED_NAME_LENGTH = 3;
// Past this size the exclusion list is a blind spot, not a review; the task
// that introduced this checker said: above 30 exclusions, redesign it.
const EXCLUSION_LIMIT = 30;
// Weights one `{placeholder}` above any copy length when ranking matches.
const PLACEHOLDER_PENALTY = 1000;

const ROOT = new URL("../../", import.meta.url);
const E2E_DIR = new URL("../", import.meta.url);
const MESSAGES_DIR = new URL("../../apps/web/src/i18n/messages/", import.meta.url);
const SEEDS_DIR = new URL("../../prisma/seeds/", import.meta.url);

// Declares persona names, product names and typed report text: inputs, never UI copy.
const FIXTURE_DATA_SUFFIX = "e2e/setup/fixture-data.ts";
// The checker's own unit samples hold Cyrillic on purpose; they are not scenario expectations.
const SELF_FILES = new Set(["e2e/setup/ui-strings.ts", "e2e/setup/ui-strings.test.ts"]);

interface Candidate {
  readonly file: string;
  readonly line: number;
  readonly value: string;
}

interface DictionaryValue {
  readonly source: string;
  readonly key: string;
  readonly value: string;
}

interface Verdict {
  readonly kind: "dictionary" | "test data" | "mismatch";
  readonly reason: string;
}

interface Interpretation {
  readonly score: number;
  readonly reason: string;
}

interface Report {
  readonly checked: readonly string[];
  readonly excluded: readonly string[];
  readonly mismatches: readonly string[];
}

function listTsFiles(dir: URL): readonly URL[] {
  return readdirSync(dir, { recursive: true, encoding: UTF8 })
    .filter((name) => name.endsWith(".ts"))
    .map((name) => new URL(name, dir));
}

function readDictionary(): readonly DictionaryValue[] {
  const out: DictionaryValue[] = [];
  for (const locale of LOCALES) {
    const dir = new URL(`${locale}/`, MESSAGES_DIR);
    readdirSync(dir, { encoding: UTF8 })
      .filter((name) => name.endsWith(".json"))
      .forEach((name) => {
        const parsed: unknown = JSON.parse(readFileSync(new URL(name, dir), UTF8));
        walkJson(parsed, "", { source: `${locale}/${name}`, out });
      });
  }
  return out;
}

interface JsonSink {
  readonly source: string;
  readonly out: DictionaryValue[];
}

function walkJson(node: unknown, key: string, sink: JsonSink): void {
  if (typeof node === "string") sink.out.push({ source: sink.source, key, value: node });
  else if (Array.isArray(node))
    node.forEach((item, index) => {
      walkJson(item, `${key}[${index}]`, sink);
    });
  else if (typeof node === "object" && node !== null)
    Object.entries(node).forEach(([name, value]) => {
      walkJson(value, key === "" ? name : `${key}.${name}`, sink);
    });
}

/** Every string a seed writes into the database: report texts, names, products. */
function readSeedLines(): readonly string[] {
  const lines = listTsFiles(SEEDS_DIR).flatMap((file) =>
    scanTsStrings(readFileSync(file, UTF8)).map((entry) => normalizeText(entry.value)),
  );
  return [...new Set(lines)];
}

function scenarioCandidates(): readonly Candidate[] {
  return listTsFiles(E2E_DIR)
    .map((url) => ({ url, file: relative(fileURLToPath(ROOT), fileURLToPath(url)) }))
    .filter((entry) => !SELF_FILES.has(entry.file))
    .flatMap((entry) =>
      scanTsStrings(readFileSync(entry.url, UTF8))
        .filter((found) => hasCyrillic(found.value))
        .map((found) => ({ file: entry.file, line: found.line, value: found.value })),
    );
}

function testData(reason: string): Verdict {
  return { kind: "test data", reason };
}

function classify(
  candidate: Candidate,
  dictionary: readonly DictionaryValue[],
  seeds: readonly string[],
): Verdict {
  if (candidate.file.endsWith(FIXTURE_DATA_SUFFIX)) return testData("persona fixture input");
  const literal = normalizeText(candidate.value);
  if (seeds.includes(literal)) return testData("exact seed line");
  const best = pickInterpretation(
    bestDictionaryMatch(literal, dictionary),
    bestEmbeddedMatch(literal, dictionary, seeds),
  );
  if (best !== undefined) return { kind: "dictionary", reason: best.reason };
  if (isSeedFragment(literal, seeds)) return testData("text of a seeded report line");
  return { kind: "mismatch", reason: "no ru or en dictionary value matches" };
}

function isSeedFragment(literal: string, seeds: readonly string[]): boolean {
  return literal.length >= MIN_SEED_FRAGMENT_LENGTH && seeds.some((line) => line.includes(literal));
}

/** A value with fewer `{placeholders}` and more copy explains a literal better. */
function matchScore(value: string): number {
  return value.length - PLACEHOLDER_PENALTY * placeholderCount(value);
}

function bestDictionaryMatch(
  literal: string,
  dictionary: readonly DictionaryValue[],
): Interpretation | undefined {
  return bestOf(dictionary.map((entry) => interpretation(entry, literal, "")));
}

/** Allows a seeded product name where the dictionary keeps a `{placeholder}`. */
function bestEmbeddedMatch(
  literal: string,
  dictionary: readonly DictionaryValue[],
  seeds: readonly string[],
): Interpretation | undefined {
  const names = seeds.filter(
    (seed) => seed.length >= MIN_EMBEDDED_NAME_LENGTH && seed !== literal && literal.includes(seed),
  );
  return bestOf(names.flatMap((name) => restInterpretations(literal, name, dictionary)));
}

function restInterpretations(
  literal: string,
  name: string,
  dictionary: readonly DictionaryValue[],
): (Interpretation | undefined)[] {
  const rest = literal.replaceAll(name, " ").replaceAll(/ {2,}/gu, " ").trim();
  if (rest.length === 0) return [];
  return dictionary.map((entry) =>
    interpretation(entry, rest, ` with the seeded name "${name}" in its place`),
  );
}

function interpretation(
  entry: DictionaryValue,
  text: string,
  note: string,
): Interpretation | undefined {
  if (!dictionaryMatches(entry.value, text)) return undefined;
  return { score: matchScore(entry.value), reason: `${entry.source} ${entry.key}${note}` };
}

function bestOf(candidates: readonly (Interpretation | undefined)[]): Interpretation | undefined {
  let best: Interpretation | undefined;
  for (const candidate of candidates) {
    if (candidate !== undefined && (best === undefined || candidate.score > best.score))
      best = candidate;
  }
  return best;
}

function pickInterpretation(
  direct: Interpretation | undefined,
  embedded: Interpretation | undefined,
): Interpretation | undefined {
  if (direct === undefined) return embedded;
  if (embedded === undefined || direct.score >= embedded.score) return direct;
  return embedded;
}

function analyze(): Report {
  const dictionary = readDictionary();
  const seeds = readSeedLines();
  const checked: string[] = [];
  const excluded: string[] = [];
  const mismatches: string[] = [];
  for (const candidate of scenarioCandidates()) {
    const verdict = classify(candidate, dictionary, seeds);
    const entry = `${candidate.file}:${candidate.line} "${candidate.value}" (${verdict.reason})`;
    if (verdict.kind === "dictionary") checked.push(entry);
    else if (verdict.kind === "test data") excluded.push(entry);
    else mismatches.push(entry);
  }
  return { checked, excluded, mismatches };
}

const REPORT = analyze();

void test("every Russian scenario literal exists in the ru or en dictionaries", (context) => {
  context.diagnostic(`dictionary-checked ${String(REPORT.checked.length)} scenario literals:`);
  REPORT.checked.forEach((entry) => {
    context.diagnostic(`  ${entry}`);
  });
  assert.deepEqual(REPORT.mismatches, []);
  assert.ok(REPORT.checked.length > 0, "the scanner found no UI literal at all, which is wrong");
});

void test("test-data exclusions stay reviewed and few", (context) => {
  REPORT.excluded.forEach((entry) => {
    context.diagnostic(`  excluded ${entry}`);
  });
  assert.ok(
    REPORT.excluded.length <= EXCLUSION_LIMIT,
    `excluded ${String(REPORT.excluded.length)} strings, over the limit of ${String(
      EXCLUSION_LIMIT,
    )}: redesign the checker instead of growing the blind spot`,
  );
});

void test("the scanner keeps literal text out of comments and regexes", () => {
  const substitution = "$" + "{x}";
  const sample = [
    `import { x } from "пакет"; // "не строка"`,
    `const a = 'Тест {name}'; const re = /it's fine [a/b]/u;`,
    `const t = \`Шаблон ${substitution}\`;`,
  ].join("\n");
  const entries = scanTsStrings(sample);
  assert.deepEqual(
    entries.map((entry) => entry.value),
    ["пакет", "Тест {name}", "Шаблон "],
  );
  const literal = entries.find((entry) => entry.value.startsWith("Тест"));
  assert.equal(literal?.line, 2);
});

void test("dictionary matching folds NBSP and placeholders", () => {
  assert.ok(dictionaryMatches("Сформировано {generatedAt}", "Сформировано"));
  assert.ok(dictionaryMatches("Фильтры ({count})", "Фильтры (0)"));
  assert.ok(dictionaryMatches("Панель\u00A0управления", "Панель управления"));
  assert.ok(
    dictionaryMatches("Saved {count, plural, one {# item} other {# items}}.", "Saved 3 items."),
  );
  assert.ok(!dictionaryMatches("Отмена", "Отменить"));
  assert.ok(!dictionaryMatches("Неделя {range}", "Месяц {range}"));
  assert.ok(!dictionaryMatches("{count}", "любые слова"), "a bare placeholder is not UI copy");
  assert.equal(placeholderCount("Saved {count, plural, one {# item} other {# items}}."), 1);
});

// Repeatable dictionary integrity checks shared by the test suite. They are
// deliberately pure so the same check can be exercised against corrupted input.

export const DICTIONARY_MAX_BYTES = 20_000;

export function flattenMessages(messages: unknown, prefix = ""): ReadonlyMap<string, string> {
  const entries = new Map<string, string>();
  if (typeof messages === "string") {
    entries.set(prefix, messages);
    return entries;
  }
  if (messages === null || typeof messages !== "object" || Array.isArray(messages)) {
    return entries;
  }
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix.length === 0 ? key : `${prefix}.${key}`;
    for (const [nestedKey, nestedValue] of flattenMessages(value, path)) {
      entries.set(nestedKey, nestedValue);
    }
  }
  return entries;
}

const ICU_ARGUMENT_NAME = /^[A-Za-z_][\w.-]*/u;
const ICU_BRANCH_TYPES = new Set(["plural", "select", "selectordinal"]);
const ICU_SELECTOR_STOP = /[\s{},]/u;

interface IcuArgumentHeader {
  readonly name: string;
  readonly type: string | undefined;
  readonly styleStart: number | undefined;
  readonly end: number;
}

// Apostrophes quote ICU syntax only before `{`, `}` or `#`; a prose apostrophe
// such as "Won't" stays ordinary text.
function findQuoteEnd(message: string, cursor: number): number {
  const quote = message.indexOf("'", cursor);
  if (quote === -1) return message.length;
  if (message.charAt(quote + 1) === "'") return findQuoteEnd(message, quote + 2);
  return quote + 1;
}

function skipIcuQuote(message: string, index: number): number {
  const next = message.charAt(index + 1);
  if (next === "'") return index + 2;
  if (next !== "{" && next !== "}" && next !== "#") return index + 1;
  return findQuoteEnd(message, index + 1);
}

function findBraceFrom(message: string, index: number, depth: number): number {
  if (index >= message.length) return message.length;
  const char = message.charAt(index);
  if (char === "'") return findBraceFrom(message, skipIcuQuote(message, index), depth);
  if (char === "{") return findBraceFrom(message, index + 1, depth + 1);
  if (char === "}") return depth === 1 ? index : findBraceFrom(message, index + 1, depth - 1);
  return findBraceFrom(message, index + 1, depth);
}

function findMatchingBrace(message: string, open: number): number {
  return findBraceFrom(message, open, 0);
}

function skipWhitespace(message: string, start: number): number {
  const match = /^\s*/u.exec(message.slice(start));
  return start + (match?.[0].length ?? 0);
}

function readTypeAndStyle(message: string, name: string, cursor: number): IcuArgumentHeader | null {
  const index = skipWhitespace(message, cursor);
  const typeEnd = message.slice(index).search(/[,}]/u);
  if (typeEnd === -1) return null;
  const type = message.slice(index, index + typeEnd).trim();
  const delimiter = index + typeEnd;
  if (message.charAt(delimiter) === "}") {
    return { name, type, styleStart: undefined, end: delimiter + 1 };
  }
  return { name, type, styleStart: delimiter + 1, end: delimiter + 1 };
}

function readArgumentHeader(message: string, open: number): IcuArgumentHeader | null {
  const cursor = skipWhitespace(message, open + 1);
  const match = ICU_ARGUMENT_NAME.exec(message.slice(cursor));
  if (match?.[0] === undefined) return null;
  const name = match[0];
  const afterName = skipWhitespace(message, cursor + name.length);
  const delimiter = message.charAt(afterName);
  if (delimiter === "}")
    return { name, type: undefined, styleStart: undefined, end: afterName + 1 };
  if (delimiter !== ",") return null;
  return readTypeAndStyle(message, name, afterName + 1);
}

function skipBranchSeparators(message: string, start: number): number {
  const index = skipWhitespace(message, start);
  if (message.charAt(index) !== ",") return index;
  return skipBranchSeparators(message, skipWhitespace(message, index + 1));
}

function selectorEnd(message: string, start: number): number {
  const offset = message.slice(start).search(ICU_SELECTOR_STOP);
  return offset === -1 ? message.length : start + offset;
}

function collectBranchBodies(message: string, start: number, names: Set<string>): number {
  const index = skipBranchSeparators(message, start);
  if (index >= message.length) return message.length;
  if (message.charAt(index) === "}") return index + 1;
  const tokenEnd = selectorEnd(message, index);
  const selector = message.slice(index, tokenEnd);
  if (selector.length === 0) return collectBranchBodies(message, index + 1, names);
  if (selector.startsWith("offset:")) return collectBranchBodies(message, tokenEnd, names);
  const open = skipWhitespace(message, tokenEnd);
  if (message.charAt(open) !== "{") return open;
  const close = findMatchingBrace(message, open);
  collectIcuNames(message.slice(open + 1, close), names);
  return collectBranchBodies(message, close + 1, names);
}

function collectArgumentsFromOpen(message: string, open: number, names: Set<string>): number {
  const header = readArgumentHeader(message, open);
  if (header === null) return open + 1;
  names.add(header.name);
  if (header.styleStart === undefined || header.type === undefined) return header.end;
  if (ICU_BRANCH_TYPES.has(header.type)) {
    return collectBranchBodies(message, header.styleStart, names);
  }
  return findMatchingBrace(message, open) + 1;
}

function collectFrom(message: string, start: number, names: Set<string>): void {
  const open = message.indexOf("{", start);
  if (open === -1) return;
  const quote = message.indexOf("'", start);
  if (quote !== -1 && quote < open) {
    collectFrom(message, skipIcuQuote(message, quote), names);
    return;
  }
  collectFrom(message, collectArgumentsFromOpen(message, open, names), names);
}

function collectIcuNames(message: string, names: Set<string>): void {
  collectFrom(message, 0, names);
}

// Extracts every ICU argument, including variables nested inside plural,
// selectordinal and select branch bodies.
export function icuArguments(message: string): ReadonlySet<string> {
  const names = new Set<string>();
  collectIcuNames(message, names);
  return names;
}

function sameSet(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  if (left.size !== right.size) return false;
  for (const value of left) {
    if (!right.has(value)) return false;
  }
  return true;
}

export interface DictionaryArea {
  readonly area: string;
  readonly ru: unknown;
  readonly en: unknown;
  readonly ruBytes: number;
  readonly enBytes: number;
}

function sizeErrors(area: DictionaryArea): readonly string[] {
  const errors: string[] = [];
  if (area.ruBytes >= DICTIONARY_MAX_BYTES) {
    errors.push(`ru/${area.area}.json is ${String(area.ruBytes)} bytes (must be < 20,000 bytes)`);
  }
  if (area.enBytes >= DICTIONARY_MAX_BYTES) {
    errors.push(`en/${area.area}.json is ${String(area.enBytes)} bytes (must be < 20,000 bytes)`);
  }
  return errors;
}

function parityErrors(
  area: string,
  ruFlat: ReadonlyMap<string, string>,
  enFlat: ReadonlyMap<string, string>,
): readonly string[] {
  const missingEn = [...ruFlat.keys()]
    .filter((key) => !enFlat.has(key))
    .map((key) => `en/${area}.json is missing key ${key}`);
  const missingRu = [...enFlat.keys()]
    .filter((key) => !ruFlat.has(key))
    .map((key) => `ru/${area}.json is missing key ${key}`);
  return [...missingEn, ...missingRu];
}

function emptyErrors(
  area: string,
  locale: string,
  flat: ReadonlyMap<string, string>,
): readonly string[] {
  return [...flat]
    .filter(([, value]) => value.trim().length === 0)
    .map(([key]) => `${locale}/${area}.json key ${key} is empty`);
}

function placeholderErrors(
  area: string,
  ruFlat: ReadonlyMap<string, string>,
  enFlat: ReadonlyMap<string, string>,
): readonly string[] {
  return [...ruFlat].flatMap(([key, value]) => {
    const english = enFlat.get(key);
    if (english === undefined) return [];
    if (sameSet(icuArguments(value), icuArguments(english))) return [];
    return [`placeholder mismatch for ${area}.${key}`];
  });
}

export function validateDictionaryAreas(areas: readonly DictionaryArea[]): readonly string[] {
  return areas.flatMap((area) => {
    const ruFlat = flattenMessages(area.ru);
    const enFlat = flattenMessages(area.en);
    return [
      ...sizeErrors(area),
      ...parityErrors(area.area, ruFlat, enFlat),
      ...emptyErrors(area.area, "ru", ruFlat),
      ...emptyErrors(area.area, "en", enFlat),
      ...placeholderErrors(area.area, ruFlat, enFlat),
    ];
  });
}

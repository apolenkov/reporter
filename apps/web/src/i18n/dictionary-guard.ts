// Repeatable dictionary integrity checks shared by the test suite. They are
// deliberately pure so the same check can be exercised against corrupted input.

const BYTES_PER_KIBIBYTE = 1024;
const DICTIONARY_MAX_KIBIBYTES = 20;

export const DICTIONARY_MAX_BYTES = DICTIONARY_MAX_KIBIBYTES * BYTES_PER_KIBIBYTE;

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

interface IcuScanState {
  readonly depth: number;
  readonly names: ReadonlySet<string>;
}

function scanIcuChar(
  state: IcuScanState,
  char: string,
  index: number,
  message: string,
): IcuScanState {
  if (char === "{") {
    const match = /^(\w+)/u.exec(message.slice(index + 1));
    const names =
      state.depth === 0 && match?.[1] !== undefined
        ? new Set([...state.names, match[1]])
        : state.names;
    return { depth: state.depth + 1, names };
  }
  if (char === "}") return { depth: Math.max(0, state.depth - 1), names: state.names };
  return state;
}

// Extracts only top-level ICU argument names; nested plural/select branch bodies
// are ignored because they are value forms, not additional arguments.
export function icuArguments(message: string): ReadonlySet<string> {
  const indexes = Array.from({ length: message.length }, (_, index) => index);
  return indexes.reduce<IcuScanState>(
    (state, index) => scanIcuChar(state, message.charAt(index), index, message),
    { depth: 0, names: new Set<string>() },
  ).names;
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
    errors.push(`ru/${area.area}.json is ${String(area.ruBytes)} bytes (must be < 20 KB)`);
  }
  if (area.enBytes >= DICTIONARY_MAX_BYTES) {
    errors.push(`en/${area.area}.json is ${String(area.enBytes)} bytes (must be < 20 KB)`);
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

// Repeatable dictionary integrity checks shared by the test suite. They are
// deliberately pure so the same check can be exercised against corrupted input.

import {
  isLiteralElement,
  isPluralElement,
  isPoundElement,
  isSelectElement,
  isTagElement,
  type MessageFormatElement,
  parse,
} from "@formatjs/icu-messageformat-parser";

export const DICTIONARY_MAX_BYTES = 20_000;

function isMessageGroup(messages: unknown): messages is object {
  return messages !== null && typeof messages === "object" && !Array.isArray(messages);
}

export function flattenMessages(messages: unknown, prefix = ""): ReadonlyMap<string, string> {
  if (typeof messages === "string") return new Map([[prefix, messages]]);
  if (!isMessageGroup(messages)) return new Map();
  return new Map(
    Object.entries(messages).flatMap(([key, value]) => {
      const path = prefix.length === 0 ? key : `${prefix}.${key}`;
      return [...flattenMessages(value, path)];
    }),
  );
}

function childElements(element: MessageFormatElement): readonly MessageFormatElement[] {
  if (isTagElement(element)) return element.children;
  if (isSelectElement(element) || isPluralElement(element)) {
    return Object.values(element.options).flatMap((option) => option.value);
  }
  return [];
}

// Extracts every ICU argument, including variables nested inside plural, select
// and tag bodies. The parser is the one next-intl formats these messages with.
export function icuArguments(message: string): ReadonlySet<string> {
  const names = new Set<string>();
  // The loop also visits the nested elements appended while it runs.
  const pending = [...parse(message)];
  for (const element of pending) {
    if (!isLiteralElement(element) && !isPoundElement(element)) names.add(element.value);
    pending.push(...childElements(element));
  }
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

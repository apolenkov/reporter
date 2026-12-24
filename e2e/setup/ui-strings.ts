// Pure helpers behind ui-strings.test.ts: a TypeScript scanner for static
// string literals and the dictionary matcher. The scanner threads an
// immutable cursor through small pure steps and only ever appends to its
// result list, so every function stays a plain function per the shared
// standard (no classes, no mutable state).

export interface SourceString {
  readonly value: string;
  readonly line: number;
}

interface Scan {
  readonly src: string;
  readonly at: number;
  readonly line: number;
  readonly prev: string;
  readonly word: string;
  readonly found: SourceString[];
}

interface ChunkEnd {
  readonly at: number;
  readonly ended: boolean;
}

interface Quoted {
  readonly value: string;
  readonly at: number;
  readonly closed: boolean;
}

const CYRILLIC = /\p{Script=Cyrillic}/u;
const WORD_CHAR = /[A-Za-z0-9_$]/u;
const WILDCARD = String.raw`[\s\S]*`;

/** A `/` opens a regex literal, not a division, right after these characters. */
const REGEX_ALLOWED_AFTER = new Set("=,([{;!&?:|+-*%<>~^");
const REGEX_AFTER_KEYWORDS = new Set([
  "return",
  "typeof",
  "case",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "else",
  "yield",
  "await",
]);
const REGEX_SPECIALS = new Set(". * + ? ^ $ { } ( ) | [ ] \\".split(" "));
// The three alternatives start with disjoint characters, so the search stays linear.
const REGEX_LITERAL = /^\/(?:\\.|\[[^\]\n\\]*\]|[^/\\\n[])+?\/[a-z]*/u;
const BRACE_DELTA = new Map([
  ["{", 1],
  ["}", -1],
]);
// Quoted literal bodies: the two alternatives start disjointly, so the match stays linear.
const QUOTED_BODY: ReadonlyMap<string, RegExp> = new Map([
  ['"', /^"(?:\\[\s\S]|[^"\\\n])*"/u],
  ["'", /^'(?:\\[\s\S]|[^'\\\n])*'/u],
]);

export function hasCyrillic(value: string): boolean {
  return CYRILLIC.test(value);
}

/** Counts a no-break space as an ordinary space, the way the screen renders both. */
export function normalizeText(value: string): string {
  return value.replaceAll("\u00A0", " ");
}

/**
 * True when a rendered UI string equals a dictionary value, with every
 * `{placeholder}` (also inside ICU plural blocks) standing for any text.
 * A value that is only placeholders is interpolated data, not UI copy,
 * so it matches nothing.
 */
export function dictionaryMatches(value: string, literal: string): boolean {
  const normalized = normalizeText(value);
  if (!hasCopyOutsidePlaceholders(normalized)) return false;
  return placeholderPattern(normalized).test(normalizeText(literal));
}

/** Counts top-level `{placeholder}` blocks, ICU plural blocks as one. */
export function placeholderCount(value: string): number {
  return placeholderRanges(value).length;
}

/** Spans of every balanced `{...}` block, ICU plural blocks as one range. */
function placeholderRanges(value: string): readonly [number, number][] {
  const ranges: [number, number][] = [];
  let at = 0;
  while (at < value.length) {
    const open = value.indexOf("{", at);
    const close = open === -1 ? -1 : findClosingBrace(value, open);
    if (close === -1) break;
    ranges.push([open, close]);
    at = close + 1;
  }
  return ranges;
}

/** Every static string literal and template chunk, with its 1-based start line. */
export function scanTsStrings(source: string): readonly SourceString[] {
  let scan: Scan = { src: source, at: 0, line: 1, prev: "", word: "", found: [] };
  while (scan.at < scan.src.length) scan = stepChar(scan);
  return scan.found;
}

function stepChar(scan: Scan): Scan {
  const handler = HANDLERS.get(scan.src.charAt(scan.at));
  if (handler === undefined) return plainChar(scan);
  return handler(scan);
}

function plainChar(scan: Scan): Scan {
  const ch = scan.src.charAt(scan.at);
  const word = WORD_CHAR.test(ch) ? scan.word + ch : "";
  const prev = WORD_CHAR.test(ch) || ch.trim() === "" ? scan.prev : ch;
  return advanceTo({ ...scan, word, prev }, scan.at + 1);
}

function advanceTo(scan: Scan, to: number): Scan {
  const newlines = scan.src.slice(scan.at, to).split("\n").length - 1;
  return { ...scan, line: scan.line + newlines, at: Math.min(to, scan.src.length) };
}

const HANDLERS: ReadonlyMap<string, (scan: Scan) => Scan> = new Map([
  ["/", slash],
  ['"', (scan: Scan) => readQuoted(scan, '"')],
  ["'", (scan: Scan) => readQuoted(scan, "'")],
  ["`", readTemplate],
]);

function slash(scan: Scan): Scan {
  const second = scan.src.charAt(scan.at + 1);
  if (second === "/") return skipLineComment(scan);
  if (second === "*") return skipBlockComment(scan);
  return slashOrRegex(scan);
}

function slashOrRegex(scan: Scan): Scan {
  const allowed =
    scan.prev === "" || REGEX_ALLOWED_AFTER.has(scan.prev) || REGEX_AFTER_KEYWORDS.has(scan.word);
  const end = allowed ? probeRegexEnd(scan.src, scan.at) : 0;
  return advanceTo({ ...scan, prev: "/", word: "" }, end === 0 ? scan.at + 1 : end);
}

function skipLineComment(scan: Scan): Scan {
  const end = scan.src.indexOf("\n", scan.at + 2);
  return advanceTo(scan, end === -1 ? scan.src.length : end);
}

function skipBlockComment(scan: Scan): Scan {
  const end = scan.src.indexOf("*/", scan.at + 2);
  return advanceTo(scan, end === -1 ? scan.src.length : end + 2);
}

function readQuoted(scan: Scan, quote: string): Scan {
  const quoted = quotedValue(scan.src, scan.at, quote);
  if (quoted.closed && quoted.value.length > 0)
    scan.found.push({ value: quoted.value, line: scan.line });
  return advanceTo({ ...scan, prev: quote, word: "" }, quoted.at);
}

/** Reads a template literal; static chunks are values, `${...}` bodies are scanned as code. */
function readTemplate(scan: Scan): Scan {
  let cursor = advanceTo(scan, scan.at + 1);
  for (;;) {
    const chunkStart = cursor.at;
    const chunkLine = cursor.line;
    const end = findTemplateChunkEnd(cursor);
    const text = cursor.src.slice(chunkStart, end.at).replaceAll("\\", "");
    if (text.length > 0) scan.found.push({ value: text, line: chunkLine });
    if (end.ended) return advanceTo(cursor, end.at + 1);
    cursor = scanExpression(advanceTo(cursor, end.at + 2));
  }
}

/** Where the static template text stops: a backtick, an interpolation or the file end. */
function findTemplateChunkEnd(scan: Scan): ChunkEnd {
  let at = scan.at;
  while (at < scan.src.length) {
    if (endsChunk(scan.src, at)) return { at, ended: scan.src.charAt(at) === "`" };
    at = scan.src.charAt(at) === "\\" ? at + 2 : at + 1;
  }
  return { at, ended: true };
}

function endsChunk(src: string, at: number): boolean {
  const ch = src.charAt(at);
  if (ch === "`") return true;
  return ch === "$" && src.charAt(at + 1) === "{";
}

/** Consumes an interpolated expression body; the opening `{` is already read. */
function scanExpression(scan: Scan): Scan {
  let cursor = scan;
  let depth = 1;
  while (depth > 0 && cursor.at < cursor.src.length) {
    const delta = BRACE_DELTA.get(cursor.src.charAt(cursor.at));
    if (delta === undefined) cursor = stepChar(cursor);
    else {
      depth += delta;
      cursor = advanceTo(cursor, cursor.at + 1);
    }
  }
  return cursor;
}

function hasCopyOutsidePlaceholders(value: string): boolean {
  let rest = value;
  for (const [open, close] of [...placeholderRanges(value)].reverse())
    rest = `${rest.slice(0, open)}${rest.slice(close + 1)}`;
  return /\p{L}|\p{N}/u.test(rest);
}

function placeholderPattern(value: string): RegExp {
  let pattern = "";
  let at = 0;
  for (const [open, close] of placeholderRanges(value)) {
    pattern += escapeText(value.slice(at, open));
    // A rendered placeholder can vanish, and then its separator goes with it.
    if (pattern.endsWith(" ")) pattern = `${pattern.slice(0, -1)} ?`;
    pattern += WILDCARD;
    at = close + 1;
  }
  return new RegExp(`^${pattern}${escapeText(value.slice(at))}$`, "u");
}

function escapeText(text: string): string {
  let escaped = "";
  for (const ch of text) escaped += escapeChar(ch);
  return escaped;
}

function escapeChar(ch: string): string {
  return REGEX_SPECIALS.has(ch) ? `\\${ch}` : ch;
}

function findClosingBrace(value: string, open: number): number {
  let depth = 0;
  for (let i = open; i < value.length; i += 1) {
    depth += BRACE_DELTA.get(value.charAt(i)) ?? 0;
    if (depth === 0) return i;
  }
  return -1;
}

function quotedValue(src: string, start: number, quote: string): Quoted {
  const body = QUOTED_BODY.get(quote);
  let lineEnd = src.indexOf("\n", start);
  if (lineEnd === -1) lineEnd = src.length;
  const match = body === undefined ? null : body.exec(src.slice(start, lineEnd));
  if (match === null) return { value: "", at: start + 1, closed: false };
  return {
    value: match[0].slice(1, -1).replaceAll("\\", ""),
    at: start + match[0].length,
    closed: true,
  };
}

/** End of a regex literal at `slash`, or 0 when none closes on the same line. */
function probeRegexEnd(src: string, slash: number): number {
  let lineEnd = src.indexOf("\n", slash);
  if (lineEnd === -1) lineEnd = src.length;
  const match = REGEX_LITERAL.exec(src.slice(slash, lineEnd));
  if (match === null) return 0;
  return slash + match[0].length;
}

interface RecordIdentity {
  readonly stableId?: string | null | undefined;
  readonly priorityRank?: number | null | undefined;
}

interface SectionRecords {
  readonly items?: readonly RecordIdentity[];
  readonly risks?: readonly RecordIdentity[];
  readonly decisions?: readonly RecordIdentity[];
}

const VERSION_SEVEN = /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/iu;
const HEX = 16;
const HIGH_DIGITS = 8;
const TIME_DIGITS = 12;
const COUNTER_DIGITS = 3;
const PREFIX_DIGITS = TIME_DIGITS + COUNTER_DIGITS;
const RANDOM_START = "00000000-0000-7000".length;
const NO_TICK = -1n;
const TICK = 1n;
const TICKS_PER_MS = 4096n;

function lexicalOrder(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function compareIds(left: string, right: string): number {
  if (!left || !right) return Number(!left) - Number(!right);
  const leftNew = VERSION_SEVEN.test(left);
  const rightNew = VERSION_SEVEN.test(right);
  if (leftNew !== rightNew) return Number(leftNew) - Number(rightNew);
  const bytes = leftNew ? lexicalOrder(left.toLowerCase(), right.toLowerCase()) : 0;
  return bytes || lexicalOrder(left, right);
}

/** Sort by explicit priority, then legacy IDs, then UUIDv7 entry order. */
export function compareReportRecords(left: RecordIdentity, right: RecordIdentity): number {
  const rank =
    (left.priorityRank ?? Number.MAX_SAFE_INTEGER) -
    (right.priorityRank ?? Number.MAX_SAFE_INTEGER);
  return rank || compareIds(left.stableId ?? "", right.stableId ?? "");
}

function recordTick({ stableId }: RecordIdentity): bigint {
  if (!stableId || !VERSION_SEVEN.test(stableId)) return NO_TICK;
  const stamp = stableId.slice(0, TIME_DIGITS + 1).replace("-", "");
  const counter = stableId.slice(RANDOM_START - COUNTER_DIGITS, RANDOM_START);
  return BigInt(`0x${stamp}${counter}`);
}

function greatestTick(section: SectionRecords): bigint {
  const rows = [section.items, section.risks, section.decisions].flatMap((group) => group ?? []);
  return rows.reduce((highest, row) => {
    const tick = recordTick(row);
    return tick > highest ? tick : highest;
  }, NO_TICK);
}

/**
 * Allocate UUIDv7 IDs by zero-based input position in one write. The 48-bit
 * timestamp and 12-bit counter form one number so overflow advances the logical
 * clock. Web Crypto supplies the variant and 62 random bits for each record.
 */
export function recordIdSequence(section: SectionRecords): (index: number) => string {
  const clock = BigInt(Date.now()) * TICKS_PER_MS;
  const previous = greatestTick(section);
  const first = clock > previous ? clock : previous + TICK;
  return (index) => {
    const tick = first + BigInt(index);
    const prefix = tick.toString(HEX).padStart(PREFIX_DIGITS, "0");
    if (prefix.length > PREFIX_DIGITS) throw new RangeError("Section record timestamp exhausted");
    const high = prefix.slice(0, HIGH_DIGITS);
    const low = prefix.slice(HIGH_DIGITS, TIME_DIGITS);
    const counter = prefix.slice(TIME_DIGITS);
    return `${high}-${low}-7${counter}${crypto.randomUUID().slice(RANDOM_START)}`;
  };
}

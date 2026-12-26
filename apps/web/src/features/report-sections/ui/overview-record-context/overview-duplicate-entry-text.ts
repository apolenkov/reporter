// What counts as "the same record": a weekly entry repeats one of its unit's
// entries when the texts agree once casing and repeated spaces are ignored.
// Casing and spacing carry no meaning in a weekly entry, and the lead who
// retypes or re-pastes a line means the line, not its exact bytes.

/** Casing-insensitive, whitespace-collapsed identity of one entered text. */
export function normalizeEntryText(text: string): string {
  return text.trim().replaceAll(/\s+/gu, " ").toLocaleLowerCase();
}

/** A blank entry duplicates nothing; every other text matches by identity. */
export function isDuplicateEntryText(text: string, existing: Iterable<string>): boolean {
  const wanted = normalizeEntryText(text);
  if (wanted.length === 0) return false;
  for (const entry of existing) {
    if (normalizeEntryText(entry) === wanted) return true;
  }
  return false;
}

/** Indexes into the accepted lines, never into the pre-existing records. */
export function duplicateLineIndexes(
  lines: readonly string[],
  existing: Iterable<string>,
): number[] {
  const seen = new Set(Array.from(existing, normalizeEntryText));
  return lines.flatMap((line, index) => {
    const key = normalizeEntryText(line);
    if (!key) return [];
    if (seen.has(key)) return [index];
    seen.add(key);
    return [];
  });
}

export function weekEntryTextsKey(
  kind: "product" | "activity",
  id: string,
  week: "current" | "next",
): string {
  return `${kind}:${id}:${week}`;
}

export interface WeekTextsUnit {
  readonly id: string;
  readonly kind: "product" | "activity";
  readonly columns: {
    readonly currentWeek: {
      readonly items: readonly { readonly text: string; readonly stableId?: string | null }[];
    };
    readonly nextWeek: {
      readonly items: readonly { readonly text: string; readonly stableId?: string | null }[];
    };
  };
}

/**
 * Normalized entry texts of every unit and week, indexed for the create guard;
 * the week holds what the report already keeps — an entry without a server
 * identity is this session's own unsaved line, not a record of the week. A
 * retried save after a failure must not collide with the line it is retrying.
 */
export function weekEntryTextsIndex(
  units: readonly WeekTextsUnit[],
): ReadonlyMap<string, readonly string[]> {
  const index = new Map<string, string[]>();
  for (const unit of units) {
    const weeks = [
      ["current", unit.columns.currentWeek.items],
      ["next", unit.columns.nextWeek.items],
    ] as const;
    for (const [week, items] of weeks) {
      index.set(
        weekEntryTextsKey(unit.kind, unit.id, week),
        items
          .filter((item) => item.stableId !== undefined && item.stableId !== null)
          .map((item) => normalizeEntryText(item.text)),
      );
    }
  }
  return index;
}

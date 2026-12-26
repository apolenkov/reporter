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

/**
 * Lines of a pasted list that repeat an entry of the unit and week or an
 * earlier line of the same paste. The warning names records, not keystrokes:
 * one text repeated three times is one duplicate, so every distinct repeated
 * text — against the week or inside the paste — counts exactly once.
 */
export function pastedDuplicateCount(lines: readonly string[], existing: Iterable<string>): number {
  const recorded = new Set<string>(Array.from(existing, normalizeEntryText));
  const counts = new Map<string, number>();
  for (const line of lines) {
    const key = normalizeEntryText(line);
    if (key.length > 0) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const distinct = Array.from(counts.entries());
  return distinct.filter(([key, count]) => recorded.has(key) || count > 1).length;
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

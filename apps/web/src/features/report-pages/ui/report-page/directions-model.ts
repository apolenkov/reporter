import {
  activityHasRecords,
  type HeadActivityRecords,
  isQuietActivity,
} from "../../../report-sections";

export interface DirectionGroups {
  /** Something to read: a note or records. */
  readonly events: readonly HeadActivityRecords[];
  /** A red or yellow mark with nothing behind it. */
  readonly noReason: readonly HeadActivityRecords[];
  readonly quiet: readonly HeadActivityRecords[];
}

function hasNote(card: HeadActivityRecords): boolean {
  return card.note !== null && card.note.trim() !== "";
}

/** Splits the directions, already in severity order, by what there is to say. */
export function groupDirections(cards: readonly HeadActivityRecords[]): DirectionGroups {
  const told = (card: HeadActivityRecords) => hasNote(card) || activityHasRecords(card);
  return {
    events: cards.filter(told),
    noReason: cards.filter((card) => !told(card) && !isQuietActivity(card)),
    quiet: cards.filter(isQuietActivity),
  };
}

/** The one line of a direction: its note, else the first risk, else the first work. */
export function directionGist(card: HeadActivityRecords): string | undefined {
  if (hasNote(card)) return card.note ?? undefined;
  const risk = card.risks.find(({ severity }) => severity === "blocked") ?? card.risks[0];
  return (
    risk?.risk ?? card.currentItems[0]?.text ?? card.nextItems[0]?.text ?? card.decisions[0]?.text
  );
}

import { sortByPriorityRank } from "../../../../../../report-sections";
import type { CarryCandidate } from "../guided-weekly-model";

type OrderedRow = Pick<CarryCandidate, "stableId" | "priorityRank" | "unitKey" | "weekStart">;

/**
 * The one order of the last-week list: the newest week first; inside a week the
 * products and activities as `This and next` shows them; inside one of them
 * priority works first, then the order of entry. It reads nothing but the row
 * itself, so an answer or a later page of history never moves the other rows.
 */
export function orderCarryRows<T extends OrderedRow>(
  rows: readonly T[],
  unitKeys: readonly string[],
): readonly T[] {
  const places = new Map(unitKeys.map((key, index) => [key, index]));
  const placeOf = (row: T) => places.get(row.unitKey) ?? unitKeys.length;
  return sortByPriorityRank(rows).toSorted((left, right) => {
    if (left.weekStart !== right.weekStart) return right.weekStart > left.weekStart ? 1 : -1;
    return placeOf(left) - placeOf(right);
  });
}

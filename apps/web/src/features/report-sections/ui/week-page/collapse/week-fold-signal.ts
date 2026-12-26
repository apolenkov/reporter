"use client";

import { useState } from "react";

import type { StatusOverviewLineageRow } from "../../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewItem,
  StatusOverviewUnit,
} from "../../../model/status-overview-next-step/status-overview";

// A folded card keeps no rows on screen, so a record that joins it from
// anywhere else — the record panel, another tab, a server echo — would pass
// unseen. The baseline of seen records follows the card while it is open and
// freezes when the lead folds it; the counter counts what arrived since.
function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, at) => right[at] === id);
}

/** What a card holds: its week records and its saved risks and decisions. */
export function cardRecordIds(
  unit: StatusOverviewUnit,
  rows: readonly StatusOverviewLineageRow[],
): string[] {
  const items = rows
    .flatMap((row) => [row.current, row.next])
    .filter((item): item is StatusOverviewItem => item !== null)
    .map((item) => item.stableId ?? item.key);
  return [...items, ...(unit.records ?? []).map((record) => record.key)];
}

export function useFoldedArrivals(collapsed: boolean, identities: readonly string[]): number {
  const [baseline, setBaseline] = useState<readonly string[]>(identities);
  if (!collapsed && !sameIds(baseline, identities)) setBaseline(identities);
  if (!collapsed) return 0;
  return identities.filter((id) => !baseline.includes(id)).length;
}

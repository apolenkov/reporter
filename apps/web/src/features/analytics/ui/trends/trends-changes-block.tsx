"use client";

import {
  CANONICAL_STATUS_PRECEDENCE,
  type CanonicalStatus,
  type TrafficLightHistoryOutput,
} from "@weeklyreport/shared";
import { type JSX, type ReactNode, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
// Kept for the existing page entry point. All visible changes and risk counts
// now live together in TrafficLightHistoryTable, not in a second card.
export const TrendsChangesBlock: (props: {
  readonly history: Pick<TrafficLightHistoryOutput, "periods" | "rows" | "newRisksWithoutProduct">;
}) => null = () => null;

export function StatusChange({
  previous,
  current,
}: {
  readonly previous: CanonicalStatus;
  readonly current: CanonicalStatus;
}): JSX.Element | null {
  const t = useTranslations("headDashboard");
  if (previous === "empty" || current === "empty" || previous === current) return null;
  const recovered = CANONICAL_STATUS_PRECEDENCE[current] < CANONICAL_STATUS_PRECEDENCE[previous];
  return (
    <span className="ml-2 text-compact text-muted-foreground">
      <span aria-hidden="true">{recovered ? "↑" : "↓"}</span>{" "}
      {recovered ? t("trends.recovered") : t("trends.slipped")}
    </span>
  );
}

interface UnchangedRowsProps {
  readonly count: number;
  readonly columnCount: number;
  readonly children: ReactNode;
}

export function UnchangedRows({
  count,
  columnCount,
  children,
}: UnchangedRowsProps): JSX.Element | null {
  const t = useTranslations("headDashboard");
  const [expanded, setExpanded] = useState(false);
  if (count === 0) return null;
  const toggle = () => {
    setExpanded((value) => !value);
  };
  return (
    <>
      <tr>
        <td colSpan={columnCount} className="px-3 py-1">
          <button
            type="button"
            aria-expanded={expanded}
            className="sticky left-3 min-h-11 rounded-sm text-sm font-semibold text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring"
            onClick={toggle}
          >
            {t("trends.unchangedProducts", { count })}
          </button>
        </td>
      </tr>
      {expanded && children}
    </>
  );
}

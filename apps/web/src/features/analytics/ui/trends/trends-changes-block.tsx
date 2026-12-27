"use client";

import {
  CANONICAL_STATUS_PRECEDENCE,
  type CanonicalStatus,
  type TrafficLightHistoryOutput,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import { type JSX, type ReactNode, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
function AvailabilityChange({ appeared }: { readonly appeared: boolean }): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <span className="text-compact text-muted-foreground">
      {appeared ? t("trends.statusAppeared") : t("trends.statusDisappeared")}
    </span>
  );
}

export function StatusChange({
  previous,
  current,
}: {
  readonly previous: CanonicalStatus;
  readonly current: CanonicalStatus;
}): JSX.Element | null {
  const t = useTranslations("headDashboard");
  if (previous === current) return null;
  if (previous === "empty" || current === "empty") {
    return <AvailabilityChange appeared={previous === "empty"} />;
  }
  const recovered = CANONICAL_STATUS_PRECEDENCE[current] < CANONICAL_STATUS_PRECEDENCE[previous];
  return (
    <span className="ml-2 text-compact text-muted-foreground">
      <span aria-hidden="true">{recovered ? "↑" : "↓"}</span>{" "}
      {recovered ? t("trends.recovered") : t("trends.slipped")}
    </span>
  );
}

interface UnchangedRowsProps {
  readonly label: string;
  readonly count: number;
  readonly columnCount: number;
  readonly children: ReactNode;
}

export function UnchangedRows({
  label,
  count,
  columnCount,
  children,
}: UnchangedRowsProps): JSX.Element | null {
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
            {label}
          </button>
        </td>
      </tr>
      {expanded && children}
    </>
  );
}

export function useUnchangedLabel(rows: TrafficLightHistoryOutput["rows"], index: number): string {
  const t = useTranslations("headDashboard");
  const blocked = rows.filter(
    (row) => trafficLightToCanonical(row.statuses[index]) === "blocked",
  ).length;
  const atRisk = rows.filter(
    (row) => trafficLightToCanonical(row.statuses[index]) === "at-risk",
  ).length;
  const counts = [
    blocked > 0 ? t("trends.foldedBlocked", { count: blocked }) : "",
    atRisk > 0 ? t("trends.foldedAtRisk", { count: atRisk }) : "",
  ]
    .filter(Boolean)
    .join(", ");
  const base = t("trends.unchangedProducts", { count: rows.length });
  return counts.length > 0 ? t("trends.unchangedDetails", { base, counts }) : base;
}

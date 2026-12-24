"use client";

import type { TrafficLightStatus } from "@weeklyreport/shared";
import { CANONICAL_STATUS_PRECEDENCE, trafficLightToCanonical } from "@weeklyreport/shared";
import { useState } from "react";

import type { LeadActivityCard } from "../../../report-sections";

// green < yellow < red — the risk/blocker floor forbids a manual lower below
// it. The ordering comes from the shared canonical ladder; this is a lookup,
// not a private precedence table.
function trafficRank(status: TrafficLightStatus): number {
  return CANONICAL_STATUS_PRECEDENCE[trafficLightToCanonical(status)];
}

type RaiseSeverity = "at-risk" | "blocked";

// What a pill click means, given the lead's stored pick and the record-only
// alarm floor. Pure so the pill row stays presentation-only.
type StatusPickOutcome =
  | { readonly kind: "refused" }
  | { readonly kind: "requires-risk"; readonly severity: RaiseSeverity }
  | { readonly kind: "ignored" }
  | { readonly kind: "write" };

// A raise is never the only record of an alarm: yellow needs any covering
// risk, red a covering blocker. An unbacked raise routes through risk
// creation, then lands via the render-time floor once the risk is saved.
function unbackedRaise(
  next: TrafficLightStatus,
  floor: TrafficLightStatus | null,
): RaiseSeverity | null {
  if (next !== "green" && trafficRank(next) > trafficRank(floor ?? "green")) {
    return next === "red" ? "blocked" : "at-risk";
  }
  return null;
}

// A floor ABOVE the stored choice means the pill is showing the floor, not
// the lead's pick — clicking it must not overwrite the lower stored value,
// so clearing the covering risk restores it.
function isFloorPick(
  next: TrafficLightStatus,
  stored: TrafficLightStatus,
  floor: TrafficLightStatus | null,
): boolean {
  return (
    floor != null &&
    trafficRank(floor) > trafficRank(stored) &&
    trafficRank(next) === trafficRank(floor)
  );
}

function resolveStatusPick(
  next: TrafficLightStatus,
  stored: TrafficLightStatus,
  floor: TrafficLightStatus | null,
): StatusPickOutcome {
  if (floor != null && trafficRank(next) < trafficRank(floor)) {
    return { kind: "refused" };
  }
  const severity = unbackedRaise(next, floor);
  if (severity !== null) return { kind: "requires-risk", severity };
  if (isFloorPick(next, stored, floor)) return { kind: "ignored" };
  return { kind: "write" };
}

interface StatusPickInput {
  readonly card: LeadActivityCard;
  readonly onStatusChange: (activityId: string, status: TrafficLightStatus) => void;
  readonly onRaiseRequiresRisk: (activityId: string, severity: RaiseSeverity) => void;
}

// The refusal notice explains the floor observed at pick time. Keeping the
// observed floor beside it lets an observed floor change invalidate the
// stored explanation — a stale "resolve the risk" hint must not outlive the
// risk it referred to, nor return when a floor reappears without a new pick.
function useRefusal(floor: TrafficLightStatus | null) {
  const [refusal, setRefusal] = useState<{
    readonly floor: TrafficLightStatus | null;
    readonly refused: boolean;
  }>({ floor, refused: false });
  if (refusal.floor !== floor) {
    setRefusal({ floor, refused: false });
  }
  const record = (refused: boolean): void => {
    setRefusal({ floor, refused });
  };
  return [refusal.refused, record] as const;
}

interface StatusPickState {
  readonly displayStatus: TrafficLightStatus;
  readonly refused: boolean;
  readonly pick: (next: TrafficLightStatus) => void;
}

export function useStatusPick(input: StatusPickInput): StatusPickState {
  const { card, onStatusChange, onRaiseRequiresRisk } = input;
  // The enforceable floor is the RECORD-ONLY alarmFloor (covering risks/blockers),
  // NOT derivedStatus — which folds in the lead's own stored choice and would
  // wrongly lock a status the lead raised themselves.
  const floor = card.alarmFloor;
  const [refused, setRefused] = useRefusal(floor);
  const stored: TrafficLightStatus = card.status ?? "green";
  // Display the lead's current pick floored by the alarm, computed client-side so
  // the active pill tracks a local pick immediately (no save+refetch needed).
  const displayStatus: TrafficLightStatus =
    floor != null && trafficRank(floor) > trafficRank(stored) ? floor : stored;

  function pick(next: TrafficLightStatus) {
    const outcome = resolveStatusPick(next, stored, floor);
    setRefused(outcome.kind === "refused");
    if (outcome.kind === "requires-risk") {
      onRaiseRequiresRisk(card.activityId, outcome.severity);
      return;
    }
    if (outcome.kind === "write") onStatusChange(card.activityId, next);
  }

  return { displayStatus, refused, pick };
}

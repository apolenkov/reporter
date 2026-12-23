const OUTCOME_EXPECTATIONS = [
  {
    outcome: "done",
    currentType: "current",
    currentStatus: "done",
    priorType: "current",
    priorStatus: "done",
  },
  {
    outcome: "continue",
    currentType: "current",
    currentStatus: "in_progress",
    priorType: "current",
    priorStatus: "in_progress",
  },
  {
    outcome: "plan_next",
    currentType: "current",
    currentStatus: "in_progress",
    priorType: "next",
    priorStatus: "planned",
  },
  {
    outcome: "wont_do",
    currentType: "current",
    currentStatus: "in_progress",
    // A prior plan closed as Won't do belongs to this week's report.
    priorType: "current",
    priorStatus: "planned",
  },
] as const;

export const OUTCOME_CASES = (["current", "prior"] as const).flatMap((sourceKind) =>
  OUTCOME_EXPECTATIONS.map((expected) => ({ sourceKind, ...expected })),
);

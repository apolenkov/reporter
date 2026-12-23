import { sortByPriorityRank, type WeeklyProductReport } from "../../../report-sections";

export type ProductEssence =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "missingReason" }
  // Plans, decisions and put-off work only: a line still says where the week stands.
  | { readonly kind: "noOutcome" };

function firstBlockedRisk(report: WeeklyProductReport) {
  return report.risks.find((risk) => risk.severity === "blocked");
}

// Work that was put off is no outcome of the week.
function mainWeekOutcome(report: WeeklyProductReport): string | undefined {
  return sortByPriorityRank(report.currentWeek).find(
    ({ status }) => status !== "paused" && status !== "postponed",
  )?.text;
}

// Essence comes only from recorded risks and work: an escalation description
// can be a machine sentence without the actual reason.
export function productEssence(report: WeeklyProductReport): ProductEssence | null {
  const risk = firstBlockedRisk(report) ?? report.risks[0];
  if (risk) return { kind: "text", text: risk.problem };
  if (report.status === "blocked" || report.status === "at-risk") {
    return { kind: "missingReason" };
  }
  const outcome = mainWeekOutcome(report);
  if (outcome !== undefined) return { kind: "text", text: outcome };
  // The note about a mark without a risk is the row's line already.
  return report.unbackedMark ? null : { kind: "noOutcome" };
}

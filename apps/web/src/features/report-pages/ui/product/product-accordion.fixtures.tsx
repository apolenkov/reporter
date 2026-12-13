import type {
  WeeklyProductReport,
  WeeklyReportDecision,
  WeeklyReportItem,
  WeeklyReportRisk,
} from "../../../report-sections";

export function makeReport(
  overrides?: Partial<WeeklyProductReport>,
): WeeklyProductReport {
  return {
    id: "p1",
    authorIds: ["author-1"],
    initials: "PA",
    name: "Product Alpha",
    status: "on-track",
    statusLabel: "On track",
    leads: "Alice",
    currentWeek: [],
    nextWeek: [],
    risks: [],
    decisions: [],
    priorities: [],
    ...overrides,
  };
}

export function makeItem(
  overrides: Partial<WeeklyReportItem> & { id: string },
): WeeklyReportItem {
  return {
    stageLead: "Dev · AL",
    stage: "Development",
    owner: "AL",
    text: `Item ${overrides.id}`,
    status: "in-progress",
    ...overrides,
  };
}

export function makeRisk(
  overrides: Partial<WeeklyReportRisk> & { id: string },
): WeeklyReportRisk {
  return {
    badge: "Product Alpha · Development",
    stage: "Development",
    owner: "AL",
    severity: "at-risk",
    text: "Problem — Impact: I — Mitigation: M",
    problem: "Problem",
    impact: "I",
    mitigation: "M",
    ...overrides,
  };
}

export function makeDecision(
  overrides: Partial<WeeklyReportDecision> & { id: string },
): WeeklyReportDecision {
  return {
    badge: "Product Alpha",
    owner: "AL",
    text: `Decision ${overrides.id}`,
    ...overrides,
  };
}

export const reportWithContent = makeReport({
  currentWeek: [makeItem({ id: "c1", text: "Ship it", priorityRank: 1 })],
});

export const itemRows = (container: HTMLElement) => [
  ...container.querySelectorAll('[data-accordion-row="item"]'),
];

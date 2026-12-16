export const STATUS_OVERVIEW_COLUMN_HEADER_IDS = {
  previouslyPlanned: "status-overview-previously-planned-heading",
  currentWeek: "status-overview-current-week-heading",
  nextWeek: "status-overview-next-week-heading",
} as const;

export const STATUS_OVERVIEW_COLUMNS = [
  { key: "previouslyPlanned", source: "previous", label: "Last week" },
  { key: "currentWeek", source: "current", label: "This week" },
  { key: "nextWeek", source: "next", label: "Next week" },
] as const;

export const TIMELINE_GRID = "overview-week-grid";

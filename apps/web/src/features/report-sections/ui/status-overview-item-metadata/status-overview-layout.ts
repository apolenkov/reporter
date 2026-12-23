export const STATUS_OVERVIEW_COLUMN_HEADER_IDS = {
  previouslyPlanned: "status-overview-previously-planned-heading",
  currentWeek: "status-overview-current-week-heading",
  nextWeek: "status-overview-next-week-heading",
} as const;

export const STATUS_OVERVIEW_COLUMNS = [
  {
    key: "previouslyPlanned",
    source: "previous",
    labelKey: "weeks.last",
    tabKey: "weekTabsShort.last",
  },
  {
    key: "currentWeek",
    source: "current",
    labelKey: "weeks.current",
    tabKey: "weekTabsShort.current",
  },
  {
    key: "nextWeek",
    source: "next",
    labelKey: "weeks.next",
    tabKey: "weekTabsShort.next",
  },
] as const;

export const TIMELINE_GRID = "overview-week-grid";

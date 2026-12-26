## Why

The Trends page opens on a full year, which on a phone and on most desktops
turns into a very wide status table with no visible change since the previous report and
no weekly risk history. Gaps between published periods look like ordinary
adjacent columns, an unsubmitted lead report is quiet while a submitted one is
loud, and neither week dates nor statuses lead to the report of that week.

## What Changes

- A top block "What changed since the previous report" lists products that improved or
  worsened with their previous and new status, and products with new risks. When
  nothing changed it shows one calm line.
- The default window is 12 weeks; a "Year" button switches to a year. The
  choice lives in the page address (`range=year`; absent means 12 weeks).
- Gaps between published periods become narrow hatched "No reports" columns in
  the history and lead-submission tables. An unsubmitted lead report gets its
  own noticeable "Not submitted" mark with an icon, while a submitted report
  stays quiet; the two marks use different words.
- Week dates and status cells link to `/reports/<reportId>` when the period
  carries a report id admitted for the role. Access rules do not change.
- The history table gains a weekly "Open risks" row with the number of open
  risks per period. The existing `analytics.trafficLightHistory` query returns
  open risk counts and report ids from the same winning snapshot and scope as
  statuses; no new query procedure is added.

- Review fixes: the page itself never scrolls sideways at phone width; the sticky name column stays within 40% of the visible width and hyphenates Russian words; data columns hold the "No status" label whole; "No reports" is written visibly only in the gap header and kept for screen readers in cells; open-risk numbers align left like status labels.

- "New risks" compares the records of the two newest periods on the server
  instead of subtracting open counts. Only numbers leave the server.

## Non-goals

- No charts, no dense icon-only status matrix, no status vocabulary or ordering
  changes; tables and status words stay, newest stays on the left.
- No changes to slides, the head dashboard, the report page or Admin.
- No wider report access and no new analytics selection path.

## Impact

- Specs: `trends-chart-semantics`, `trends-query-window`,
  `analytics-query-correctness`.
- Code: shared analytics schema, API analytics repository and period math, the
  web analytics feature and Trends page, Russian and English dictionaries.

## Remaining work

The minimum widths of the name and two data columns total 25.5rem. Check two visible weeks and the name-column limit at phone widths. The delta covers the remaining work. The other requirements are in the current specifications.

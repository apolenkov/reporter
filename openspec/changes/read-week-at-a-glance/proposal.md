## Why

Readers of the weekly report and Trends still have to work to see the essentials: lead submissions do not show how many leads submitted in a period and missed reports are buried, the latest week in the status history is only highlighted and not named, published and archived reports hide the sections behind closed accordions, and loading placeholders in Trends and on the dashboard do not match the grid they replace.

## What Changes

- Lead submissions shows a per-period total "Submitted N of M" ("Отправили N из M") and lists reporters with at least one missed submission before reporters without omissions, keeping the existing order inside each group.
- The latest week column in status history carries the visible word "Latest" ("Последняя") in its header; column order is unchanged.
- Published and archived reports open every section that has content on first display; live reports keep their current collapsed default, and sections stay manually collapsible.
- The Trends section loading placeholder renders the same sticky-first-column table grid as the loaded tables, and the dashboard KPI loading placeholder renders the same responsive three-card grid and card surface as the KPI cards.
- On a phone one whole Trends period column fits beside the names, and a status that does not fit wraps instead of being cut. Archive this change after `ui-texts-terminology`: both restate the readable-tables requirement, and this text already carries its wording.
- The history summary explains a streak that is longer than the listed weeks: archived weeks count too.

## Non-goals

- No new server procedures or analytics queries.
- No changes to live report section defaults, slides, print, PDF or admin surfaces.

## Impact

`apps/web/src/features/analytics/ui`, `apps/web/src/features/dashboard/ui`, `apps/web/src/features/report-pages/ui/weekly`, their `ru`/`en` dictionaries and tests.

## Remaining work

The history table reserves a fixed minimum width for an unbroken badge. Verify the narrow-screen wrapping rule with enlarged text. The delta covers the remaining work. The other requirements are in the current specifications.

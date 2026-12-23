## 1. Contract

- [x] 1.1 Add `trends-chart-semantics` requirements for per-period submission totals, missed rows first, and the latest-column header word.
- [x] 1.2 Add a `report-card-clarity` requirement for content sections open by default in published and archived reports.
- [x] 1.3 Add `loading-layout-stability` and `dashboard-interaction-stability` requirements for Trends and dashboard KPI skeletons.

## 2. Web

- [x] 2.1 Lead submissions: compute per-period submitted/total totals, render them per period, and order rows with a missed submission first.
- [x] 2.2 Status history: show the "Latest" label in the latest period header without changing column order.
- [x] 2.3 Weekly report: open content-bearing sections by default when the report is published or archived.
- [x] 2.4 Skeletons: build the Trends table placeholder from the loaded table classes and the KPI placeholder from the KPI grid and card classes.
- [x] 2.5 Trends on a phone: one whole period column fits and status words wrap instead of being cut.
- [x] 2.6 History: the streak line says that archived weeks count when it is longer than the list.

## 3. Verification

- [x] 3.1 `npx openspec validate read-week-at-a-glance --strict`
- [x] 3.2 Targeted web tests, eslint on changed files, `tsc6 --noEmit -p apps/web/tsconfig.json`, and prettier.

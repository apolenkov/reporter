## 1. Contract

- [x] 1.1 Delta for `trends-chart-semantics`: change block, gaps, weekly open
      risks, links to reports, narrow layout, honest submission states.
- [x] 1.2 Delta for `trends-query-window`: 12-week default and year choice in
      the page address.
- [x] 1.3 Delta for `analytics-query-correctness`: report id and weekly open
      risk counts with the same scope as statuses.

## 2. Shared and API

- [x] 2.1 Analytics periods carry the report id of the winning snapshot.
- [x] 2.2 `trafficLightHistory` returns weekly open risk counts and per-project
      risk counts from the same scoped snapshot.
- [x] 2.3 A foreign group's risks stay out of history risk counts.

## 3. Web

- [x] 3.1 Top block "What changed since the previous report" with names, statuses, new
      risks and a calm line when nothing changed.
- [x] 3.2 12-week default window and a Year button kept in the page address.
- [x] 3.3 Hatched "No reports" gap columns and a distinct "Not submitted" mark.
- [x] 3.4 Week dates and statuses link to the period report; no access change.
- [x] 3.5 Weekly "Open risks" row in the history table.
- [x] 3.6 Narrow layout: two weeks visible at 390px, no page overflow at 360px
      with 160% text.
- [x] 3.7 Phone table polish: the name column stays within 40% of the visible
      width and hyphenates Russian words, data columns fit the "No status" label
      whole, "No reports" repeats only in the gap header visibly, and open-risk
      numbers align left like status labels.

- [x] 3.8 "New risks" counted on the server from the risk records (identity,
      then text, one to one, per product) and shown as received.

## 4. Verification

- [x] 4.1 `openspec validate trends-show-what-changed --strict`.
- [x] 4.2 Targeted web tests, eslint, web typecheck and prettier on changed
      files.
- [x] 4.3 Targeted API and shared analytics tests.

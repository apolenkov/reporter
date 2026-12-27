## Why

The head and viewer report lists products twice and never says what happened. Twelve tiles repeat the same twelve rows with the same status and leads; ten empty activity cards push the products to the third screen. The header shows three conflicting statuses and a published report never names who published it or when. A reader has to open every row to learn the blocker, the risk or the week's main outcome.

## What Changes

- A collapsed product row shows one essence line: blocker text, otherwise risk text, otherwise the main outcome of the week. A blocked or at-risk product without a risk or blocker record says "Reason not stated" instead of repeating an escalation description.
- Products are ordered blocked, at-risk, no status, on track. Products without updates fold into one expandable "No updates: N" line.
- The Portfolio Overview becomes a dense table of contents with links to sections instead of repeating the section cards. Its section-filter note appears only when the filter exists.
- Directions follow the products, sort by severity, hide zero counters, fold calm empty directions into "No events: N", and have no button when they have no records.
- A published report shows who published it and when. The header carries one readiness phrase instead of three statuses; the head additionally sees approved and reopen-request totals when the server provides them.
- "Portfolio Overview" is an h2 and each product section is an h3 with its button inside. Accessible names of disclosure controls start with their visible text. Report, Trends and History keep their own browser tab titles through the shared template.
- Acknowledge is renamed "Mark as read" / "Read" and sits after the report content for every role.
- Existing print attributes and print-time expansion are preserved.
- Compiled history returns no publisher name when the auto-publisher closed the report, instead of a placeholder.

## Non-goals

- New server procedures, queries, permissions, the lead editor, slides, the print route and PDF button placement.
- Automatic opening of problem products or a collapse-all control.

## Impact

`apps/web` report pages, product accordion, portfolio overview, activity strip and record details, viewer shell, head report shell, review acknowledge bar and the `ru` / `en` dictionaries. OpenSpec deltas for `report-says-what-happened`, `head-report-visibility`, `portfolio-content-presence`, `report-card-clarity`, `report-toolbar-layout` and `review-acknowledge-placement`.

This change restates requirements that `single-product-status` and `ui-texts-terminology` also modify; archive it after them.

## Remaining work

The single product list replaces the separate linked overview. Reconcile the contents links and level-two heading with the current report page. The delta covers the remaining work. The other requirements are in the current specifications.

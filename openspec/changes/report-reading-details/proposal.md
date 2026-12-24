## Why

Small things get in the way of reading a report. Two tabs of one week carry the
same title, the by-lead view does not start with the leads in trouble, slides do
not say who published the report, and on narrow screens two view switches leave
the screen.

## What Changes

- The loaded tab title of a report names its page, as the route title does:
  current report, summary report or department report.
- In the by-lead view, leads with a blocked product come first, then leads with a
  product at risk, then the rest; inside each rank the order does not change.
- Slides mode of the head and viewer names who published the report and when, on
  the organization clock with its zone.
- The head and viewer context bar wraps at every width, and the Read/Review and
  Submitted/All switches wrap on a phone.

## Non-goals

- New queries, permissions or stored data.
- The order of the by-lead overview links, which stays by status and name.
- Fullscreen slides, lead slides, print and PDF.

## Impact

`apps/web` report pages, viewer shell, lead grouping and toolbar layout; the
`documentTitle` entry of the `ru` and `en` dictionaries.

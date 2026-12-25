## Why

The head report listed every product twice (overview tiles, then collapsed sections) and said nothing
about what happened. Directions with nothing to report pushed the products down the page. The page follows
an accepted picture: one list with a line of substance per product.

## What Changes

- One `Products: N` list replaces the overview tiles and the product sections; a closed row carries the
  status, one line (blocker, risk or outcome) and the leads.
- `Directions: N` follows the products, one line per direction with something to say.
- The title names the week; the neighbouring weeks are arrows, the week list and the archived periods sit in
  a "more" menu, `Slides` and the document actions stand in the header.
- `By product / By lead` and `Read / Review` are tabs; the section filter is a menu in the list heading.
- A published report states who published it and when.
- The observer sees the same report without the head's actions.
- By lead, each lead has one card with the same product and direction rows.
- The application header is quiet for head and admin on a week's report, and for the observer on one report.

## Non-goals

- Slides, print templates, lead screens, the server and the page addresses.

## Impact

- Specs: `head-report-page` (new), `report-toolbar-layout`.
- Web: report pages, viewer shell, quiet navigation, dictionaries.

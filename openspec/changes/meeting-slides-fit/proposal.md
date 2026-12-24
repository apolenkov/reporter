## Why

At a meeting the product slide does not fit the screen: people scroll while they
talk, four narrow columns break the text, priorities are shown twice and the
risks come third. The reader has to open rows to see the impact of a risk.

## What Changes

- A slide is a scene with constant 16:9 proportions. Text and spacing follow the
  scene width, so the same slide fits 1440×900 and 1920×1080 without scrolling.
- One product per slide. The header names the status, the product once and the
  counts of the whole product. Blockers and risks come first with impact and
  author, then current work with P1/P2, then next plans and decisions.
- A long product continues on the next slide. The split is computed from the text
  before rendering, equally on the server and in the browser. No record is lost,
  clipped or shown in smaller type.
- One strip and one show mode for the head, the viewer and the lead: "Slide 1 of 7",
  arrow keys, Home, End, swipe, "Exit slide show (Esc)".
- Below 1024px of slide width the columns stack and nothing scrolls sideways.
- The lead edits a record on the slide by double-click or by an Edit button.
- Browser printing of the slides page prints a paper version of the whole deck.
- The slides of the head and the viewer sit under the same header as the report
  page: the week with its arrows, the menu, the document actions and the state
  line. One line under it holds Product/Leads, Report/Slides and "Show full screen".
- **Removed**: the Document/Presentation setting, the priority strip, legends,
  stage marks, author badges, row expansion and the "Filled X of Y" count.

## Dependencies

Archive after `slides-readable-at-a-meeting`, `lead-week-page`,
`ui-texts-terminology` and `lead-header-clarity`: this change modifies or removes
requirements they introduce.

## Non-goals

- The PDF report and the `/print` route, server data, readiness rules.
- New record fields or write endpoints.

## Impact

- Code: `apps/web/src/features/slides`, slide call sites in
  `features/report-pages`, the `site-slides` dictionaries, slide tokens in
  `packages/ui/src/styles/theme.css`, lead-form browser scenarios.
- Specs: new `meeting-slide-layout`; changes to `head-slide-density`,
  `lead-slide-by-product-grid`, `lead-slide-header-and-legend`,
  `lead-slide-row-density`, `status-slide-rendering`,
  `slide-inline-record-editing` and `report-toolbar-layout`.

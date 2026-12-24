## Context

The approved picture shows one product on a 1440×810 screen: a 760px slide and a
50px bar. The current article grows with its content and is split, on request,
by a count of 12 records. A record may be one line or 1000 characters, so a count
cannot promise a fit.

```text
before  section model -> split by density -> auto-height article (scrolls)
after   section model -> products -> layoutMeetingSlides() -> slides
                                          |                     |
                                    text widths table      scene / phone / paper
```

Server data, tRPC routes, roles, period state and database guards do not change.

## Decisions

### 1. Scene

All sizes below are scene units: 1 unit is 1/1440 of the slide width. The scene is
a size container; its root font is `1.25cqw` (18 units) and every other size is in
`em`, so one scale serves every screen. The text never gets its own smaller size.

| Part             | Size                                                                      |
| ---------------- | ------------------------------------------------------------------------- |
| Screen           | 1440×810: slide 760, show bar 50                                          |
| Slide padding    | 18 top, 28 sides, 10 bottom                                               |
| Text             | 18, line 1.3 (23.4)                                                       |
| Header           | title 34/1.2 bold, status pill 20/600, "1 of 2" 22, counts 22, line below |
| Column heading   | 20/650, takes 34 with its margin                                          |
| Columns, usual   | 450 risks, 458 current, 420 plans and decisions, gaps 28                  |
| Columns, 2 risks | 450, 450, 448, gaps 18                                                    |
| Columns, no risk | equal, gaps 28                                                            |
| Risk card        | padding 8×12, left stripe 5, radius 10, gap 8                             |
| Current row      | icon 20, gap 10, padding 5, hairline between rows, at least 72 high       |
| Plan, decision   | dot 6, indent 15, gap 8 when stacked and 26 when alone                    |
| Show bar         | 50, arrows 44×44                                                          |
| Strip card       | name in two lines 15px/650, status with icon, "1 of 7" 14px               |

In the show the scene is `min(100vw, 100dvh × 16/9)` wide and at least 16:9 high.
A 1440×900 screen has 90 spare units: the slide grows and its rows spread, the bar
stays at the bottom. In the report page the slide is the same scene without the bar.
Colours come from existing tokens in both themes; literal colours are not added.

Below 1024px of container width (`@5xl`) the scene turns into a normal page: text
18px, title 24px, status, title and counts one under another, columns stacked in
reading order. 1024 is where scene text would drop under 13px.

### 2. Layout function

Files in `apps/web/src/features/slides/model/product-scope/` (no new folder):

- `meeting-slide-products.ts`: `meetingProducts(slide, scope, locale)` turns a
  `SectionSlideModel` into products with flat records; labels such as "Impact:" are
  part of the measured text, hence the locale;
- `slide-text-height.ts`: scene constants, `textLines(text, width, fontSize)`;
- `meeting-slide-layout.ts`: `layoutMeetingSlides(products)`.

**Input**, one per product: key, title, owner (Leads scope only), status, counters
`{current, risks, blockers}`, lists `risks`, `current`, `next`, `decisions` and all
`directions`. A record has id, kind, text, author short name, tone, rank, impact,
mitigation, stages, direction name and the edit reference.

**Output**, one per slide: key `product:part`, the product, `part`, `partTotal` and
`columns: {width, blocks: {kind, continued, flowed, gap, records, directions}[]}[]`.
`flowed` marks a further column of one list (no heading), `gap` is the space the
capacity was counted with: the view uses it as the minimum and adds none that could
overflow. The view draws columns as given and decides nothing about capacity.
Row heights live in `meeting-column-height.ts`, column filling in
`meeting-slide-columns.ts`.

**Order.** Blockers, then risks, then lines of blocked or at-risk directions.
Current work and plans: P1, P2 and so on, then the rest in the present order.

**Height of a record** is `lines × 23.4` plus its paddings. `textLines` wraps words
greedily with this width table, in em:

```text
space .26   i l I . , : ; ' | ! ·  .28   f j r t ( ) [ ] - / "  .38
ШЩЖМЮФЫ W M @ —  .92   шщжмюфы w m  .80   other capitals .70   digits .60
гтсзкуэ c s x z k v y  .51   everything else .575
```

A word wider than the line is broken. Checked against 38 texts of the approved
picture: 37 line counts are equal, one is a line higher, none is lower. The author
is measured with the text, joined by a non-breaking space inside the name.

**Room.** 760 − 28 − header (13 + 41 per title line) − 12 = 666 for a one-line
title; 632 under a column heading.

**Rules**, repeated for the remaining records until none is left:

1. Risks and direction lines take one column if they fit, else two balanced
   columns, else three columns filled in order. With three columns there is
   nothing else on the slide and the rest of the risks open the next slide.
2. One risk column: current work is second, plans with decisions under them third.
   Without current work plans and decisions get a column each.
3. Two risk columns: the third column takes current work, then plans, then
   decisions, while they fit.
4. No risks left: up to three lists, a column each. A list that is alone and does
   not fit one column flows into two or three.
5. A stacked list starts only if the list above it ended and its heading with one
   record fits. A list is split only between records; the rest goes to the next
   slide under the heading "…, continued".
6. A record taller than an empty column waits for a slide where its list is alone
   in one full-width column. There 1000 characters take about ten lines.
7. Empty lists give no column; the columns that remain share the width.
8. A product without records is one slide with its header and one line of text.

The picture is the test data: its first product must give one slide, its second
one two slides with 4 + 4 risks and 8 current records, then 7, 5 and 4.

Rows share the free height only in a column filled to three quarters or more, so a
slide with one or two records keeps them under their headings.

If a font fails to load the estimate may be short by a line. The slide has a
minimum height, not a fixed one, so it grows and the show scrolls; nothing is cut.

Measuring in the browser was rejected: the server cannot do it, the split would
jump after the first paint and "1 of 7" would depend on the screen.

### 3. Products of a deck

- Product scope: a slide per product, as now; shared content keeps its own slide.
- Leads scope: a slide per product of each lead; the lead's short name follows the
  title in grey. The review order of leads stays.
- The lead's own deck: a slide per product in report order, without the name.
- Status is the worst of the product, its directions and its risks. Counts cover
  the whole product and repeat on each of its slides.
- A status mark that no complete risk explains keeps its note: a line in the risk
  column, measured like a direction line. A blocker of the product explains a red
  mark, any risk a yellow one, and then the note is not shown.
- Activity fallback slides have no records: title, status and rule 8.

### 4. Deck

`MeetingSlideDeck` serves all roles. One element holds the strip, the scene, the
show bar and the dialogs; it goes fullscreen, so the bar and editors stay visible.

- Selection is the slide key. If the part is gone, the last part of the same
  product is shown; if the product is gone, the first slide.
- Keys are read by a native listener on the deck, which needs no lint exception.
  Home, End and swipe do not exist in the present code; they are added here.
  A swipe needs 60px sideways and twice as much as vertically.
- Entering the show focuses the deck, otherwise arrow keys go to the page toolbar.
- The bar names Esc, so the timed hint and the floating pill go away.

### 5. Editing

Text is whole, so rows no longer expand. A double-click on an own row opens the
editor, by one delegated listener on `data-record-id`. Each own row also has an
Edit button: visible on hover, on focus and always on touch. Under a mouse it
overlays the row corner and takes no width from the text, so the layout is the same
for all roles. A finger must not find text under it: a stacked slide gives the button
its own place of touch height, a wide one an icon of that height right of the row.

### 6. Density

The Document/Presentation setting is redundant: every slide fits and paper has its
own version. The control, the page split, the state in the lead form, the props,
texts, tests and browser steps are removed.

### 7. Printing

- `/print` and the PDF do not use this feature and do not change. A test checks that
  all records, authors, priorities and stages are on paper.
- The slides page prints `SlidePaper`: the whole deck as a normal document, with
  every record once, author, priority, status word, impact, mitigation, stage and
  direction. It is rendered from products, not slides, on `beforeprint` with
  `flushSync`, as activity details already do; that hook moves to
  `shared/hooks/browser/use-printing.ts` for both. The scene is hidden on paper.

### 8. Not on the slide any more

Mitigation, stages, direction names of records, healthy directions, linked products,
the on-track ratio and the "Filled X of Y" count. The report keeps them; paper keeps
the first four.

### 9. Header of the slides page

The head and the viewer get the header of the report page (`ReportPageHeader`), so
switching between Report and Slides moves nothing above the content. The header and
its menu drop the link to the slides: the tabs line below carries it. That line has
no frame or background: Product/Leads on the left as tabs, Report/Slides as link
tabs (the current one has `aria-current="page"`) and the show button on the right.
On a phone it wraps and every target stays 44px high. The page takes the plain
canvas of the report page. `SlidesPage` renders all of it for both roles and owns
the full-screen state. The breadcrumb, the lifecycle pill, the framed context
toolbar and the scope switch are removed. The lead's slides are not changed here.

## Files

| Files under `features/slides`                                                         | Fate                                                                 |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| section model, product scope, foreign rows, readiness, inline draft and edit, data    | stay                                                                 |
| `slide-grid-rows`, `-model`, `-products`, `-foreign`                                  | gain rank, impact, mitigation; lose legends, badges, on-track, strip |
| `head-slide-carousel`                                                                 | becomes `slide-strip`                                                |
| `head-slides-client`, `lead-slides-client`, `lead-slides-deck-view`, `slide-skeleton` | change                                                               |
| `slide-fullscreen-button`                                                             | text button, no floating form                                        |
| `slide-density-pagination`, `slide-density-control`, `slide-grid-priority`            | deleted                                                              |
| `slide-article*`, `slide-row-marks`, `slide-row-parts`, `status-slide-deck`           | deleted                                                              |
| `deck-fullscreen-overlay`, `author-role-label`                                        | deleted                                                              |
| `slide-canvas-*` and `slide-author-*` tokens                                          | deleted                                                              |

New files go to `model/product-scope`, `ui/slide-row-marks`, `ui/slide-layout` and
`ui/tests`, each within 12 files. No folder is added.

## Risks

- **Weight.** The view is in the separately loaded part. Only the show button and
  the skeleton stay in the report page, and the density control leaves it.
- **Two decks for one step.** Between the second and the third step the lead still
  has the old deck. Steps ship together in one pull request.
- **ESLint paths.** Two files named in `eslint-config/overrides.ts` disappear. The
  settings are not edited here; the freed entries are reported.

## Rollout

No migration and no flag. Reverting the pull request restores the old view.

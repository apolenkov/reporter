## Why

A blocked product can read "Readiness: 100%" on a slide, a record status is
conveyed only by a frame tint that looks identical for "in progress" and
"paused", risks and decisions are clipped with an ellipsis, and the head's
slides mode loses the week, the period state, the submission count and the
browser tab title that the document mode shows. Stages use two different icon
sets and are almost invisible on the slide canvas.

## What Changes

- Every record row renders a visible status glyph with the same shapes the
  product header uses (in progress, planned, done, paused, at risk, blocked,
  postponed); planned has its own tone, glyph and label distinct from in-progress
  and postponed; no status word is added to the row, its hidden label, hover
  description and the footer legend carry the same word per status.
- The slide footer gains a second legend line for record statuses. The project
  status mark reuses the product status glyph instead of a colour-only dot.
- Stages use one shared icon dictionary across the app with seven
  distinguishable colours that exclude the error colour. Slide stage marks drop
  the 0.28 opacity, reach at least 3:1 contrast, name the stage for screen
  readers and appear again in the expanded row details.
- Risks and decisions are no longer clamped. The canvas no longer forces a
  900px minimum width between 640 and 900 CSS pixels, so slides do not scroll
  sideways there.
- The head slide carousel replaces "Readiness: N%" with the slide's worst
  status glyph and the same status word as the active article header, shows
  "Filled X of Y" only when a required field is actually missing, wraps the
  owner name to two lines, uses 44px arrow targets and puts the "N / M" counter
  above or below the strip so a card fits fully at 320px. The "status exactly
  once" rule is replaced by the visible carousel status plus the active article
  header.
- A single-product slide does not repeat the product name in its cards, shows the product's own status there as a glyph with its word, omits only the titled product from an activity's linked-products list, and hides the "N of 1 products on track" chip only when the slide covers one product or fewer or no product carries a status. Priority cards use a neutral surface, occupy equal-width tracks across rows, keep the rank badge to "P1" and show the author name on a separate wrappable line under the text.
- The head slides mode renders the same report header as document mode: week
  breadcrumb, lifecycle and submission badge, report title with context label,
  and the same browser tab title.

## Non-goals

- A separate Presentation toggle for the head deck.
- Changes to server payloads, PDF export, or unrelated admin controls.
- A new colour for error or status; existing tokens stay the source of truth.

## Impact

`apps/web/src/features/slides` (grid model, rows, marks, article, carousel),
`apps/web/src/features/report-pages/ui/head` (slides header and shell),
`apps/web/src/features/report-sections/ui/overview-record-context` (stage icon
dictionary), `apps/web/src/features/admin/ui/stage-assignments` (stage colour
map), shared stage presentation tokens, and the `ru`/`en` slide and head
dictionaries.

## Remaining work

The meeting deck uses a product per slide, inline authors and plain plan markers. Reconcile stage marks, the legend, coverage and priority layout with the pending meeting layout before closing either change. The delta covers the remaining work. The other requirements are in the current specifications.

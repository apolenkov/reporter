## Why

The head's compiled weekly report is still taller than a single reading sheet at
1440 px because every closed product row and every direction card spends four
lines on one fact set. The same facts can fit in two dense lines on desktop
without removing any text, status, icon, link or control.

## What Changes

- Closed product rows put the name, status and lead on the first line from
  768 px and put the essence and the unbacked-mark note on a second line,
  separated by a gap. On phones they keep the name and status, essence, then
  lead with the note on one wrapping line. A single-line essence keeps the row
  at 80 px or less.
- Direction cards put the icon, name, status word, lead and linked products on
  the first line from 768 px; the note and the summary disclosure share the
  second line. A direction without a note and without records stays one line
  at 56 px or less. Phones keep the name and status, lead and products line,
  note and button.
- Product section lists use 8 px gaps between rows.
- Buttons and row buttons keep the 44 px touch target on phones, visible focus
  and wrapping for long unbroken names without pushing the lead out.
- The published report and the viewer use the same existing components. Print
  markers stay unchanged. On paper a product row keeps the order name, note,
  lead, one per line; a direction card takes its compact form, with the same
  text in fewer lines.

## Non-goals

- No new server procedures, read-model fields, permissions or dictionaries for
  stored values.
- No changes to open product sections, record rows, slides or the PDF document.
- No duplicate published/viewer row components.

## Impact

`apps/web/src/features/report-pages/ui/product`, the product section list in
`apps/web/src/features/report-pages/ui/weekly/weekly-report-content`, the
direction strip in `apps/web/src/features/report-sections/ui/activity` and
their colocated tests. OpenSpec delta for
`report-card-clarity`.

## Remaining work

The compiled list renders adjacent product rows with borders. Verify the specified spacing in both grouping modes. The delta covers the remaining work. The other requirements are in the current specifications.

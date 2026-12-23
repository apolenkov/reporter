## 1. Specification

- [x] 1.1 Write the change deltas for `lead-slide-by-product-grid`,
      `lead-slide-header-and-legend`, `lead-slide-row-density`,
      `status-slide-rendering`, `head-slide-density` and `head-surface-parity`.

## 2. Record status and legend

- [x] 2.1 Render a visible status glyph per row with the product-header shapes;
      add hidden status text and the footer status legend.
- [x] 2.2 Replace the project status dot with the product status glyph.

## 3. Stages

- [x] 3.1 Use one shared stage icon dictionary with seven distinguishable
      colours and no error colour, across overview, admin and slides.
- [x] 3.2 Make slide stage marks solid, at least 3:1, named "Stage: …" for
      assistive technology and repeated in expanded row details.

## 4. Meeting layout

- [x] 4.1 Keep risk and decision text unclipped and remove the 900px canvas
      minimum width in the 640–900px band.
- [x] 4.2 Head carousel: status glyph and word, coverage only for a real gap,
      two-line owner name, "N / M" counter by the arrows.
- [x] 4.3 Single-product slide: no repeated product name, only the titled
      product omitted from linked products, no "N of 1" chip when the slide has
      one product or no product status, neutral priority cards, "P1" rank badge
      with the author name on a separate wrapping line.
- [x] 4.4 Head slides mode shares the document header and browser tab title.

## 5. Verification

- [x] 5.1 Colocated tests for each changed behavior pass; eslint, tsc and
      prettier pass on changed files; print tests pass.

## 6. Review fixes

- [x] 6.1 Carousel status uses the same worst status and word as the slide
      header; 44px arrows and the counter sits above or below the strip.
- [x] 6.2 Planned records get their own tone, glyph and word; completed rows
      use one word in hidden text, legend and hover description.
- [x] 6.3 Linked products omit only the titled product; the on-track chip stays
      for several products with one status; the project header shows the status
      glyph instead of a colour-only dot.
- [x] 6.4 Priority cards keep the rank badge to "P1" and move the author name
      to a separate wrapping line under the text.
- [x] 6.5 Single-product slides omit the visible product name and show the
      product status as a glyph with its word; priority cards keep equal widths in a short last row.

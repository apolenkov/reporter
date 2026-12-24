## 1. Model and layout

- [ ] 1.1 Add rank, impact and mitigation to grid rows, own and co-owner; a co-owner
      row never gets a rank.
- [ ] 1.2 Add `meeting-slide-products.ts`: products, order, status, whole-product counts.
- [ ] 1.3 Add `slide-text-height.ts` with the width table and the picture's texts as tests.
- [ ] 1.4 Add `meeting-slide-layout.ts` and tests: the two products of the picture, no
      record lost or repeated, no column over its height, long records, many risks,
      missing lists, no records, equal output for equal input.

## 2. Slide, strip, show and phone

- [ ] 2.1 Add the scene: header, columns, risk card, record row, stacked form.
- [ ] 2.2 Turn the head carousel into the strip.
- [ ] 2.3 Add the show bar and the deck: selection by key, keys, swipe, focus, fullscreen.
- [ ] 2.4 Move the head and viewer decks to the new layout.
- [ ] 2.5 Add the new texts in both dictionaries and the text button of the show.

## 3. Lead, paper and cleanup

- [ ] 3.1 Move the lead deck to the new layout with double-click and Edit button.
- [ ] 3.2 Add the paper version and the shared printing hook; test paper against source.
- [ ] 3.3 Test that the printed report holds all records, authors, priorities and stages.
- [ ] 3.4 Remove density from the lead form, the toolbar and the skeletons.
- [ ] 3.5 Delete the old article, deck, marks, overlay, page split, tokens and texts.
- [ ] 3.6 Update browser scenarios and their coverage pages to the new names.

## 4. Verification

- [ ] 4.1 Per step: `pnpm exec tsc6 --noEmit -p apps/web/tsconfig.json`,
      `pnpm exec eslint --quiet` and `prettier --check` on changed files,
      `pnpm exec vitest run <file> --maxWorkers=1`.
- [ ] 4.2 On the assembled tree: `pnpm check:full` and the short browser set.
- [ ] 4.3 In the browser, for the head, the viewer and the lead, in Russian and English:
      no slide scrolls in the show at 1440×900 and 1920×1080; nothing scrolls sideways or
      is clipped at 390, 640, 768 and 900px; the paper holds every record.
- [ ] 4.4 Compare the slide, the strip, the second slide and the phone with the picture.
- [ ] 4.5 The report page stays under 900 KB.
- [ ] 4.6 At archive, refresh the Purpose of `slide-capacity-signals`, `head-slide-density`,
      `lead-slide-by-product-grid`, `lead-slide-header-and-legend`, `lead-slide-row-density`
      and the lines about them in `openspec/specs/README.md`.

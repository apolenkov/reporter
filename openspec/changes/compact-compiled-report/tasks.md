## 1. Contract

- [x] 1.1 Add `report-card-clarity` requirements for compact product rows,
      direction cards, 8 px product gaps and shared reading surfaces.

## 2. Product rows

- [x] 2.1 Compact the closed product header at 768 px and wider; keep phone
      stacking, long-name wrapping, touch target and focus visible.
- [x] 2.2 Put the essence and the unbacked-mark note on one line, separated by
      a gap, and keep print markers and screen-reader order.
- [x] 2.3 Use 8 px gaps between product rows.

## 3. Direction cards

- [x] 3.1 Compact direction cards at 768 px and wider, keeping the phone
      stack, summary button on the note line, one-line empty direction height and
      long-name wrapping.

## 4. Verification

- [x] 4.1 Tests for content order and completeness, layout classes and long name.
- [x] 4.2 `npx openspec validate compact-compiled-report --strict`.
- [x] 4.3 Targeted vitest, eslint on changed files, `tsc6 --noEmit -p
apps/web/tsconfig.json`, prettier on changed files.

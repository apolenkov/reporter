## 1. Scale

- [x] 1.1 Failing tests first: scale steps, arbitrary sizes, control labels, tabular figures and font loading.
- [x] 1.2 Theme steps, `cn` support for the 13px step and stylesheet sizes.

## 2. Web

- [x] 2.1 Shared components, admin, organization, dashboard, review, period, report and slide screens use the scale.
- [x] 2.2 Counters use proportional figures.
- [x] 2.3 The sign-in page owns the display font.
- [x] 2.4 Files edited by parallel changes move to the scale after those changes merge.

## 3. Documentation

- [x] 3.1 `DESIGN.md` and `packages/ui/README.md` describe the scale and the display font in use.

## 4. Acceptance

- [ ] 4.1 `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm spec:check`.
- [ ] 4.2 Before and after screenshots at 320, 390, 768 and 1440 CSS pixels in Russian and English, and axe in a browser.

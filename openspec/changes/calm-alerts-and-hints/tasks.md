## 1. Feedback roles and hints

- [x] 1.1 Make the shared Alert calm by default, use `role="alert"` for the destructive variant and assistant refusals, and keep calm assistant outcomes as `role="status"`; cover every outcome kind.
- [x] 1.2 Replace native title hints on the named icon controls with HintTooltip while keeping their activation and accessible names; keep the trigger mounted when the hint changes, open hints on hover and keyboard focus (`:focus-visible`) rather than focus return after a touch, and cover the theme menu and touch-close behavior.
- [x] 1.3 Show known admin server refusals at their field and keep the footer failure as the fallback.
- [x] 1.4 Remove the slide-row hover tooltip that repeats the row text and keep the disclosure; assert its absence after the tooltip timer.

## 2. Acceptance

- [x] 2.1 Targeted Vitest, ESLint, Prettier and TypeScript checks for each part.
- [x] 2.2 OpenSpec validation passes for this change.

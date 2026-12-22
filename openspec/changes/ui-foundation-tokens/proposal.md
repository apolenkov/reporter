## Why

A keyboard user cannot see where they are: the shared focus ring reaches 1.24–1.65:1 against the surfaces it sits on, and WCAG 2.2 asks for 3:1. Form fields and the reminder switch have the same problem. Dialogs, menus and tooltips name entrance animations that no stylesheet defines, so they appear abruptly, and the corner scale is out of order (`sm` 8, `md` 6, `lg` 16, `2xl` 16).

Evidence: `packages/ui/src/styles/theme.css`, the primitives in `packages/ui/src/components/ui`, and a trial compile of the theme with Tailwind 4.3.5, where 27 class names produced no CSS.

## What Changes

- An opaque focus ring token and one base `:focus-visible` outline with a 2px offset; package primitives stop suppressing it.
- A field-boundary token applied to every `input`, `textarea` and `select` from the base layer; decorative borders keep their colour.
- A default border colour, because Tailwind 4 otherwise paints `border` in the text colour.
- Entrance keyframes owned by the theme; reduced motion turns them off. No new dependency.
- An ascending corner scale. `--radius`, `--radius-sm` and `--radius-pill` keep their values.
- Menus and tooltips stack above dialogs. An opaque tooltip surface and one disabled-opacity token for the primitives.
- Forced-colors mode shows a system outline for keyboard focus.
- The reminder switch shows its state with a 3:1 boundary and has a 44px target.
- Three product-feedback surfaces stop using the undefined `--color-surface`; the landing wordmark and the desktop paper background lose their rendering defects.

## Non-goals

- A generic `--color-surface` token or a dark palette.
- Exit animations: Radix keeps a closing layer mounted until its animation ends, which would delay focus return.
- Rewriting route-local focus, radius or disabled classes outside the shared package.

## Impact

`packages/ui` styles and primitives; `apps/web/src/styles`; `policy-row.tsx`, `sdlc-tooltip.tsx` and three product-feedback components; `DESIGN.md`, `docs/design/color.md`, `packages/ui/README.md`. No API, schema or data change.

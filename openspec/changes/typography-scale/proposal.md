## Why

Text sizes are chosen screen by screen. The web app holds 70 arbitrary pixel sizes in nine different values, two of them 9px on interactive screens, although `ui-control-density` already asks for at least 12px. Buttons, field hints and error messages share the 12px caption size with badges. Counters such as "10" and "11" read as "1 0" and "1 1", because Onest gives a tabular "1" the width of a "0". The display font loads on every route but only the sign-in page uses it, and its CSS still carries settings of the font it replaced.

Evidence: `text-[..px]` classes in `apps/web/src`, `stage-chip-parts.tsx`, `portfolio-overview-cards.tsx`, `tabular-nums` badges in `portfolio-overview-table.tsx` and `lead-summary-table.tsx`, `app/layout.tsx` and `styles/pulse.css`.

## What Changes

- One scale of seven sizes in the shared theme: 12, 13, 14, 16, 18, 20 and 24px. The other Tailwind sizes are removed, so a class outside the scale produces no CSS.
- Every arbitrary size moves to a step. Record text uses 14px, buttons, hints and errors at least 13px, badges and captions 12px.
- The dashboard summary actions widen from 5.5rem to 6.75rem, because "Подробнее" with its chevron already overflowed at 12px.
- Tabular figures stay in the numeric analytics tables, where digits line up in columns. Counters, badges and row numbers use proportional figures.
- The display font loads on the sign-in page only, without the inherited stylistic set and optical size.
- Repeated declarations of the body font are removed.

## Non-goals

- The PDF and its print page, which keep their own sizes and font.
- The shared navigation and page titles, whose sizes stay as they are.
- Copy, order and layout of any screen.

## Impact

`packages/ui` theme, utilities and `cn`; class names in `apps/web/src`; `app/layout.tsx`, `app/page.tsx` and `styles/pulse.css`; `DESIGN.md` and `packages/ui/README.md`. No new dependency, API, schema or data change.

## Why

On a dark operating system the application still paints a white page, and
there is no way to choose a theme. The palette is single-valued: every token
has one light value, several components bypass the tokens with Tailwind palette
utilities, and the body paper layers and the select chevron carry literal
colors. A reader with light sensitivity cannot dim the product, while print and
PDF output must always stay on white paper.

## What Changes

- Every theme color token keeps its exact light value and gains a dark value in
  the same declaration through `light-dark()`; gradients and shadows wrap each
  color in `light-dark()`. Stage colors and slide author colors gain dark
  values too. There is no second token list and no `dark:` class variant.
- A calm green-tinted dark palette whose surfaces rise from page background to
  card to popover, with muted green, red and amber accents.
- A theme choice stored in a cookie next to the locale: `system`, `light` or
  `dark`; without a choice the product stays light. The root layout reads it on the server and sets `data-theme` on the
  html element for light and dark; no inline script.
  A client click writes the cookie and changes the attribute without a reload.
- `:root` declares `color-scheme: light dark` and the explicit `data-theme`
  selectors narrow it; print media forces light over a dark attribute and the
  print route stays light on screen.
- A theme switcher beside the language control: a three-button 44px group in
  the mobile menu and a single icon button with a three-item shared menu in the
  wide header. Russian and English labels; selection is visible beyond color.
- Literal colors in the body and paper gradients, the skeleton shimmer and the
  select chevron move to tokens; stray red, amber and white utility classes in
  organization, product feedback, the guided weekly flow and an inline text
  field move to semantic tokens. The sign-in hero keeps its always-dark look.
  Print colors stay untouched.
- Contrast coverage for both themes: text pairs at least 4.5:1, field borders,
  focus ring, icons and stage colors at least 3:1, translucent colors
  composited over their surface. A second guard requires two values for every
  color token and keeps raw colors out of components and styles outside the
  owned palettes.

## Non-goals

- A user preference stored on the server or synced between devices.
- An inline bootstrap script, a new dependency or a second stylesheet.
- Restyling the sign-in hero, the landing gradient or print/PDF output.
- Dark values for PDF files or email content.

## Impact

`packages/ui/src/styles/theme.css` and `utilities.css`, `apps/web/src/styles`,
the new web theme module and its switcher in the navigation, the root and
global error layouts, a few color classes and palette tests,
`docs/design/color.md`, and the `dark-theme` OpenSpec capability. No API,
schema or data change.

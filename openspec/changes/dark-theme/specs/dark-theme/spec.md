## ADDED Requirements

### Requirement: Theme choice is stored in a cookie and applied before paint

The shared package MUST define the theme cookie name, the ordered list of
choices (`system`, `light`, `dark`) and the parser beside the locale contract.
The root layout MUST read the cookie on the server and put `data-theme` on the
`html` element for `light` and `dark`; for `system` the attribute MUST be
absent. A missing cookie and any unrecognized value MUST mean `light`, so the
product never turns dark until a reader asks for it. The layout MUST NOT add an
inline script. A switcher click MUST write the cookie and update the `html`
attribute immediately without a page reload. `global-error.tsx` MUST read the
cookie in the browser, as it does for the language. The print route under
`apps/web/src/app/print` MUST stay light on screen, and print media MUST force
light colors with selectors that win over `data-theme="dark"`.

#### Scenario: An explicit dark cookie is rendered on the server

- **WHEN** the root layout renders with the theme cookie set to `dark`
- **THEN** the server HTML carries `data-theme="dark"` on `html`
- **AND** no inline script was emitted by the layout

#### Scenario: The cookie is missing or is garbage

- **WHEN** the theme cookie is missing or set to an unknown value
- **THEN** the root layout renders `data-theme="light"` even when the operating
  system is dark

#### Scenario: The reader follows the operating system

- **WHEN** the theme cookie is set to `system`
- **THEN** the root layout renders no `data-theme` attribute
- **AND** `color-scheme: light dark` lets the operating system decide

#### Scenario: A reader picks a theme

- **WHEN** the reader chooses Dark, Light or System in the switcher
- **THEN** the theme cookie carries the matching value
- **AND** `data-theme` on `html` becomes `dark`, `light` or is removed at once
- **AND** the page does not reload

#### Scenario: A dark theme is printed or the print route is opened

- **WHEN** the reader prints a dark page or opens the print route under a dark
  theme cookie
- **THEN** `color-scheme` resolves to light for print media and for the print
  route on screen

### Requirement: Every color token carries its light and dark value in one declaration

Every `--color-*` token in `packages/ui/src/styles/theme.css` MUST declare a
light and a dark value through `light-dark(light, dark)` in the same
declaration, except `--color-on-dark`, which stays one always-light value for
deep brand surfaces that remain dark in both themes. Light values MUST keep the
existing palette values exactly. Gradients and shadows MUST wrap each literal
color inside `light-dark()`. Stage colors (`--color-stage-*`) and slide author
colors (`--slide-author-*`) MUST also carry dark values. There MUST NOT be a
second token list or `dark:` class variants. `:root` MUST declare
`color-scheme: light dark`; explicit `data-theme="light"` and
`data-theme="dark"` selectors set the matching scheme.

#### Scenario: A token is read in both themes

- **WHEN** the theme stylesheet defines a color token
- **THEN** it has a `light-dark()` pair unless it is the documented always-dark
  `--color-on-dark` token
- **AND** its light half is byte-for-byte the previous light value

#### Scenario: A dark page is shown without an attribute

- **WHEN** the operating system prefers dark and the cookie is `system`
- **THEN** `:root` resolves `color-scheme: light dark` and the browser picks the
  dark half of every `light-dark()` token

### Requirement: Both themes meet the contrast contract

In both themes, every text-on-surface pair taken from real product surfaces
MUST reach at least 4.5:1, and field boundaries, the borders of the shared
outline `Button` variants and of the theme, quick-jump, menu and section-verdict
buttons, the focus ring, icon colors and stage colors MUST reach at least 3:1. A
screen MUST NOT give an outline `Button` the decorative border. Translucent
colors MUST be composited over the surface they are painted on before measuring. The dark palette MUST be
near-neutral graphite without the paper grid and washes, MUST NOT use pure
black, and its surfaces MUST grow lighter from background through card to
popover. Green, red and amber accents
MUST stay recognizable without glowing.

#### Scenario: Text is measured in both themes

- **WHEN** the contrast test composites the listed foreground and background
  token pairs for light and dark
- **THEN** every text pair reaches 4.5:1 and every boundary, ring, icon and
  stage pair reaches 3:1

#### Scenario: A card rests above the page

- **WHEN** dark surface luminances are compared
- **THEN** the page background is darker than the card, the card darker than
  the popover, and the page background is a green-tinted dark color, not black

### Requirement: The theme switcher sits beside the language control

The mobile navigation menu MUST offer a labelled group of three theme buttons
with at least 44px touch targets; the wide header MUST offer one icon button
that opens a three-item menu built from shared `packages/ui` dropdown parts and
does not widen the header. The selected choice MUST be visible by more than
color (pressed state and check mark). Russian and English dictionaries MUST
provide the labels «Тема», «Как в системе», «Светлая», «Тёмная» and their
English equivalents. At a 360px phone width with 160% text nothing may overflow
horizontally.

#### Scenario: A phone reader opens the navigation menu

- **WHEN** the menu opens at 360px and 160% text
- **THEN** a labelled theme group contains three buttons with 44px minimum
  height and the chosen button has a visible check mark and `aria-pressed`

#### Scenario: A desktop reader picks a theme from the header

- **WHEN** the header menu opens and the reader chooses Light
- **THEN** the menu exposes three radio-like items with the selected one checked
- **AND** the header still holds one icon trigger instead of a wider group

### Requirement: Raw colors live only in owned palettes

Body and paper gradient layers in `app.css`, the skeleton shimmer and the select
chevron in `utilities.css` MUST resolve through tokens, and the chevron MUST
follow `--color-muted-foreground`. The stray red, amber and white utility
classes in organization, product feedback, the guided weekly flow and the
inline text field MUST move to semantic tokens. The print route colors MUST NOT
change, and `pulse.css` MUST keep the sign-in hero identical in both themes. A
test MUST reject new raw red, amber, white, black, hex and rgb colors in
`apps/web/src` and `packages/ui/src` outside the named palette owners.

#### Scenario: A component needs a status or input color

- **WHEN** the color-token guard scans the web and UI sources
- **THEN** only the token palette, the browser print sheet and the print
  document palette own literal colors
- **AND** no red, amber, white or black utility class remains in the migrated
  components

#### Scenario: The select arrow renders in dark

- **WHEN** the theme changes
- **THEN** the select chevron and skeleton shimmer use their tokens and change
  with the theme

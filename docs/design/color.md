# WeeklyReport design system: color

Part of [DESIGN.md](../../DESIGN.md).

## 2. Color

The palette is authored in `packages/ui/src/styles/theme.css` as CSS custom
properties. Every color token is one `light-dark(light, dark)` declaration: the
light value comes first and stays byte-for-byte the original palette value, and
the dark value follows it. The application imports the package stylesheet
through `apps/web/src/styles/app.css`.

The dark palette is calm, green-tinted paper rather than pure black. Surfaces
rise from page paper through card to popover, and green, red and amber accents
stay recognizable without glowing.

## Core surfaces, text and borders

| Role             | Token                                            | Light                    | Dark                      | Usage                                                  |
| ---------------- | ------------------------------------------------ | ------------------------ | ------------------------- | ------------------------------------------------------ |
| Page paper       | `--color-background`                             | `#eef1ec`                | `#141716`                 | Body and base report background                        |
| Main text        | `--color-foreground`                             | `rgb(0 0 0 / 87%)`       | `#e9ecea`                 | Body and headings                                      |
| Muted surface    | `--color-muted`                                  | `#e2e6df`                | `#252a28`                 | Secondary controls and selected neutral surfaces       |
| Muted text       | `--color-muted-foreground`                       | `rgb(0 0 0 / 62%)`       | `#a9b1ad`                 | Captions, hints, inactive controls                     |
| Accent surface   | `--color-accent`                                 | `#dbe2d8`                | `#2d3331`                 | Hover and accent utility surface                       |
| Accent text      | `--color-accent-foreground`                      | `rgb(0 0 0 / 87%)`       | `#e9ecea`                 | Text on accent                                         |
| Quiet surface    | `--color-surface-muted`                          | `#f7f8f4`                | `#181b1a`                 | Low-emphasis grouped content                           |
| Hover surface    | `--color-surface-hover`                          | `#f8f6f2`                | `#222725`                 | Hover fills and toolbar frame                          |
| Empty surface    | `--color-surface-empty`                          | `#fafaf7`                | `#1a1d1c`                 | Empty states and neutral shell interiors               |
| Inset surface    | `--color-surface-inset`                          | `rgb(0 0 0 / 2%)`        | `rgb(230 240 233 / 3.5%)` | Subtle recessed surfaces                               |
| Empty tint       | `--color-surface-empty-tint`                     | `rgb(0 0 0 / 3.5%)`      | `rgb(230 240 233 / 4.5%)` | Light empty-state wash                                 |
| Skeleton tint    | `--color-surface-skeleton`                       | `rgb(0 0 0 / 4%)`        | `rgb(230 240 233 / 5%)`   | Loading surface tint                                   |
| Empty card       | `--color-surface-empty-card`                     | `rgb(0 0 0 / 4.5%)`      | `rgb(230 240 233 / 5.5%)` | Empty card interior                                    |
| Empty badge      | `--color-surface-empty-badge`                    | `rgb(255 255 255 / 35%)` | `rgb(230 240 233 / 10%)`  | Quiet badge surface                                    |
| Destructive wash | `--color-destructive-surface-subtle`             | `rgb(200 32 20 / 8%)`    | `rgb(227 137 128 / 14%)`  | Destructive area wash                                  |
| Approval wash    | `--color-approval-surface`                       | `rgb(0 117 74 / 4%)`     | `rgb(124 203 168 / 8%)`   | Approval accent wash                                   |
| Card             | `--color-card`                                   | `#fffefb`                | `#1c201e`                 | Elevated cards, tables, skeleton containers            |
| Card text        | `--color-card-foreground`                        | `rgb(0 0 0 / 87%)`       | `#e9ecea`                 | Text on cards                                          |
| Popover          | `--color-popover`                                | `#fff`                   | `#262b29`                 | Dialog, menu, and popover surfaces                     |
| Popover text     | `--color-popover-foreground`                     | `rgb(0 0 0 / 87%)`       | `#e9ecea`                 | Text in popovers                                       |
| Tooltip          | `--color-tooltip`                                | `#212121`                | `#353b39`                 | Opaque tooltip surface                                 |
| Tooltip text     | `--color-tooltip-foreground`                     | `#eef1ec`                | `#f2f0eb`                 | Text on tooltip                                        |
| Border           | `--color-border`                                 | `#ccd4c8`                | `#343a38`                 | Default border: cards, buttons and dividers            |
| Field boundary   | `--color-input`                                  | `#748071`                | `#7a837e`                 | Inputs, text areas, selects, the off switch            |
| Warm hairline    | `--color-border-warm`                            | `#ece8e2`                | `#2d3230`                 | Login-card and role-picker boundaries                  |
| Subtle border    | `--color-border-subtle`                          | `rgb(0 0 0 / 8%)`        | `rgb(230 240 233 / 8%)`   | Hairlines and report toolbar frames                    |
| Strong border    | `--color-border-strong`                          | `rgb(0 0 0 / 20%)`       | `rgb(230 235 232 / 20%)`  | Emphasized outline controls                            |
| Accent border    | `--color-border-accent-hover`                    | `rgb(0 117 74 / 30%)`    | `rgb(126 208 171 / 40%)`  | Hovered product/action outlines                        |
| Focus ring       | `--color-ring`                                   | `#006241`                | `#86d6b1`                 | Opaque keyboard focus outline and rings                |
| Overlay          | `--color-overlay`                                | `rgb(0 0 0 / 50%)`       | `rgb(6 11 9 / 72%)`       | Dialog/backdrop overlay                                |
| Paper texture    | `--color-paper-body-*` / `--color-paper-shell-*` | see `theme.css`          | see `theme.css`           | Page and report shell washes, grid lines and gold edge |

## Actions, statuses and identity

| Role                 | Token                                                                                       | Light                             | Dark                              | Usage                                           |
| -------------------- | ------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------- | ----------------------------------------------- |
| Primary action       | `--color-primary` / `--color-brand-green`                                                   | `#006241`                         | `#8fc3aa`                         | Forward actions, headings                       |
| Primary foreground   | `--color-primary-foreground`                                                                | `#fff`                            | `#0d1511`                         | Text and icons on primary                       |
| Accent action        | `--color-brand-accent`                                                                      | `#00754a`                         | `#62ab89`                         | Primary button fills, active nav accent         |
| Gold                 | `--color-brand-gold`                                                                        | `#cba258`                         | `#7f602a`                         | Brand/gold accent                               |
| Secondary surface    | `--color-secondary`                                                                         | `#e2e6df`                         | `#252a28`                         | Secondary controls                              |
| Secondary text       | `--color-secondary-foreground`                                                              | `#1e3932`                         | `#dce1de`                         | Text on secondary                               |
| Success surface      | `--color-success`                                                                           | `#d8ece4`                         | `#1f3029`                         | On-track and positive state fills               |
| Success text         | `--color-success-foreground`                                                                | `#006241`                         | `#8fc3aa`                         | Positive state text and saved icon              |
| Warning              | `--color-warning`                                                                           | `#fbbc05`                         | `#c99b45`                         | Deadline and warning accents                    |
| Destructive          | `--color-destructive`                                                                       | `#c82014`                         | `#dd8a82`                         | Errors, blocked state, destructive actions      |
| Destructive emphasis | `--color-destructive-emphasis` / `--color-destructive-emphasis-hover`                       | `#991b1b` / `#7f1d1d`             | `#e6a59e` / `#f3c6c1`             | Required marks and compact destructive controls |
| Destructive text     | `--color-destructive-foreground`                                                            | `#fff`                            | `#22100d`                         | Text on destructive                             |
| Selected neutral     | `--color-toggle-active`                                                                     | `#3f4a44`                         | `#a3b0a9`                         | Segmented control active state                  |
| Skeleton             | `--color-skeleton`                                                                          | `#d8ddd4`                         | `#2e3432`                         | Loading shimmer base                            |
| Priority row         | `--color-priority-row-bg`                                                                   | `#faf6ee`                         | `#282520`                         | Priority record tint                            |
| Highlight shadow     | `--color-highlight-shadow`                                                                  | `rgb(0 117 74 / 16%)`             | `rgb(124 203 168 / 26%)`          | Accent highlight halo                           |
| At-risk dot          | `--color-status-dot-at-risk`                                                                | `#a9780a`                         | `#e0ad3e`                         | Small status indicator                          |
| Decisions accent     | `--color-decisions-accent`                                                                  | `#4a7494`                         | `#8fb4d3`                         | Decision state kept distinct from success       |
| On-dark text         | `--color-on-dark`                                                                           | `#f2f0eb`                         | the same                          | Text on deep brand surfaces                     |
| On-track chip        | `--color-chip-on-track-bg` / `--color-chip-on-track-text` / `--color-chip-on-track-border`  | `#d8ece4` / `#1e4a36` / `#4a9470` | `#1f3029` / `#a9d2bf` / `#456b5a` | Identity/status chip trio                       |
| At-risk chip         | `--color-chip-at-risk-bg` / `--color-chip-at-risk-text` / `--color-chip-at-risk-border`     | `#ede8d8` / `#504020` / `#987040` | `#312c20` / `#dbc79b` / `#776340` | Identity/status chip trio                       |
| Blocked chip         | `--color-chip-blocked-bg` / `--color-chip-blocked-text` / `--color-chip-blocked-border`     | `#ecdcda` / `#6a1e1a` / `#a84040` | `#352625` / `#e3b3ae` / `#8a5752` | Identity/status chip trio                       |
| Blocked status fill  | `--color-status-blocked-bg`                                                                 | `#fee2e2`                         | `#342423`                         | Blocked status background                       |
| At-risk status       | `--color-status-at-risk-bg` / `--color-status-at-risk-fg` / `--color-status-at-risk-border` | `#fef3c7` / `#78350f` / `#a07c30` | `#322b1c` / `#dfc38d` / `#776340` | At-risk status background, text, border         |
| In-progress status   | `--color-status-in-progress-bg` / `--color-status-in-progress-fg`                           | `#e9eff3` / `#436079`             | `#232d34` / `#a3bfd2`             | Steel-blue progress state                       |
| Period scheduled     | `--color-period-scheduled-bg` / `--color-period-scheduled-fg`                               | `#e5e7eb` / `#374151`             | `#2a3038` / `#d3dbe5`             | Scheduled lifecycle badge                       |
| Period published     | `--color-period-published-bg` / `--color-period-published-fg`                               | `#e8e0f0` / `#6b21a8`             | `#322a3d` / `#dab6f2`             | Published lifecycle badge                       |
| Period archived      | `--color-period-archived-bg` / `--color-period-archived-fg`                                 | `#f3f4f6` / `#666d7b`             | `#262c31` / `#b9c3ce`             | Archived lifecycle badge                        |

## Stage, author and landing palette

| Role                  | Token                                                         | Light                                                                       | Dark                                                                        | Usage                                                              |
| --------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Stage colours         | `--color-stage-planning` … `--color-stage-support`            | `#0369a1`, `#0f766e`, `#a16207`, `#15803d`, `#7e22ce`, `#4f46e5`, `#475569` | `#5fa8d8`, `#4db6a8`, `#d9a441`, `#5fbf82`, `#b98ae8`, `#9098f0`, `#9aa9bd` | Stage hues; error red excluded                                     |
| Landing deep          | `--color-landing-deep` / `-shade` / `-mid` / `-tip` / `-text` | `#0c2620` / `#143b30` / `#006241` / `#00754a` / `#fff`                      | the same                                                                    | Sign-in hero, always dark; used in `apps/web/src/styles/pulse.css` |
| Landing author colors | `--slide-author-0` … `--slide-author-5`                       | `#d6e5dc`, `#d8e4f0`, `#e4dcee`, `#d5eae8`, `#e8e3d9`, `#f0dee3`            | `#243a31`, `#223447`, `#332a44`, `#203b3b`, `#3a3428`, `#402c35`            | Pastel author identity colors                                      |

## Surface recipes

Surface recipes wrap each color in `light-dark()` too. `--card-surface-border`,
`--card-surface-gradient`, `--card-surface-shadow`,
`--card-surface-shadow-hover`, `--shadow-primary-cta`, `--shadow-card-*`,
`--shadow-portfolio-card-hover`, `--shadow-stage-empty-hover`,
`--shadow-slide-card-selected` and `--shadow-brand-mark` pair each light color
with a dark one. The login primary action uses `--shadow-primary-cta`; app code must not
restate its brand-green shadow or the warm login hairline as literal values.

The sign-in hero (`apps/web/src/styles/pulse.css`) is intentionally dark in both
themes: its `--color-landing-*` tokens have one value. The print sheet
(`apps/web/src/styles/print.css`) and PDF output (`apps/web/src/app/print`) always
stay on light paper and keep literal paper and ink colors. HTML e-mails are light
by default, carry their own literal dark colors for mail apps that ask for a dark
theme, and take no tokens (`apps/api/src/modules/email/email-layout.ts`).

## Theme switching

The product opens in the light theme; the dark one appears only after a person
chooses Dark or System. `:root` declares `color-scheme: light dark`, so without an
attribute the browser picks the half matching the operating system. The theme cookie `NEXT_THEME`
stores `system`, `light` or `dark`; the root layout reads it on the server and
sets `data-theme="light"` or `data-theme="dark"`.
`:root[data-theme="light"]` and `:root[data-theme="dark"]` narrow
`color-scheme`; only the `system` choice leaves the attribute off, and a missing or garbage
cookie means light.
A switcher click writes the cookie and changes the attribute immediately without
reload. Print media overrides a dark attribute with light, and the print route
stays light on screen through `:root:has([data-print-state])`.

## Rules

- **A new color gets two values at once.** Every `--color-*` token is declared
  once as `light-dark(light, dark)` in `theme.css`; the only exceptions are
  `--color-on-dark` and `--color-landing-*`, whose surfaces stay dark in both
  themes. Translucent shades of a token use `color-mix()`. Do not
  add a second token list, a `dark:` class variant or a literal color in a
  component or stylesheet. Gradients and shadows wrap every color in
  `light-dark()`. The guard tests in
  `apps/web/src/shared/ui/style/theme-contrast.test.ts` and
  `color-token-usage.test.ts` enforce both rules.
- `--color-ring` and `--color-input` keep at least 3:1 on every surface token in
  both themes. The base stylesheet rebinds the border tokens to `--color-input`
  on `input`, `textarea` and `select`, so a field names the same border token as
  a card and still gets the stronger boundary.
- Text pairs reach at least 4.5:1 and ring, input, icon and stage pairs reach at
  least 3:1 in both themes; translucent colors are composited over their surface
  before measuring. The surface pair list lives in `theme-contrast.test.ts`.
- Use the semantic token that matches the surface or state; generic surface
  coloring is not part of the token contract. Brand green is the single forward
  commit meaning; neutral segmented active states use `--color-toggle-active`;
  reversal/lifecycle controls remain neutral or outlined. Empty panels use
  `--color-surface-empty`; elevated cards, tables and skeleton containers use
  `--color-card`. Accent foregrounds are explicit light/dark foreground tokens;
  do not rely on browser fallback colors.

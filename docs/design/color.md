# WeeklyReport design system: color

Part of [DESIGN.md](../../DESIGN.md).

## 2. Color

### Palette

The palette is authored in `packages/ui/src/styles/theme.css` as CSS custom
properties. Values are hex or `rgba()`; this is not an OKLCH palette. The
application imports the package stylesheet through
`apps/web/src/styles/app.css`.

| Role                  | Token                                                                                       | Exact current value                                              | Usage                                            |
| --------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------ |
| Page paper            | `--color-background`                                                                        | `#eef1ec`                                                        | Body and base report background                  |
| Main text             | `--color-foreground`                                                                        | `rgba(0, 0, 0, 0.87)`                                            | Body and headings                                |
| Muted surface         | `--color-muted`                                                                             | `#e2e6df`                                                        | Secondary controls and selected neutral surfaces |
| Muted text            | `--color-muted-foreground`                                                                  | `rgba(0, 0, 0, 0.62)`                                            | Captions, hints, inactive controls               |
| Accent surface        | `--color-accent`                                                                            | `#dbe2d8`                                                        | Hover and accent utility surface                 |
| Accent text           | `--color-accent-foreground`                                                                 | `rgba(0, 0, 0, 0.87)`                                            | Text on accent                                   |
| Quiet surface         | `--color-surface-muted`                                                                     | `#f7f8f4`                                                        | Low-emphasis grouped content                     |
| Hover surface         | `--color-surface-hover`                                                                     | `#f8f6f2`                                                        | Hover fills and toolbar frame                    |
| Empty surface         | `--color-surface-empty`                                                                     | `#fafaf7`                                                        | Empty states and neutral shell interiors         |
| Card                  | `--color-card`                                                                              | `#fffefb`                                                        | Elevated cards, tables, skeleton containers      |
| Card text             | `--color-card-foreground`                                                                   | `rgba(0, 0, 0, 0.87)`                                            | Text on cards                                    |
| Popover               | `--color-popover`                                                                           | `#ffffff`                                                        | Dialog, menu, and popover surfaces               |
| Popover text          | `--color-popover-foreground`                                                                | `rgba(0, 0, 0, 0.87)`                                            | Text in popovers                                 |
| Tooltip               | `--color-tooltip`                                                                           | `#212121`                                                        | Opaque tooltip surface                           |
| Border                | `--color-border`                                                                            | `#ccd4c8`                                                        | Default border: cards, buttons and dividers      |
| Field boundary        | `--color-input`                                                                             | `#748071`                                                        | Inputs, text areas, selects, the off switch      |
| Warm hairline         | `--color-border-warm`                                                                       | `#ece8e2`                                                        | Login-card and role-picker boundaries            |
| Subtle border         | `--color-border-subtle`                                                                     | `rgba(0, 0, 0, 0.08)`                                            | Hairlines and report toolbar frames              |
| Strong border         | `--color-border-strong`                                                                     | `rgba(0, 0, 0, 0.2)`                                             | Emphasized outline controls                      |
| Accent border hover   | `--color-border-accent-hover`                                                               | `rgba(0, 117, 74, 0.3)`                                          | Hovered product/action outlines                  |
| Focus ring            | `--color-ring`                                                                              | `#006241`                                                        | Opaque keyboard focus outline and rings          |
| Primary action        | `--color-primary` / `--color-brand-green`                                                   | `#006241`                                                        | Forward actions, headings                        |
| Primary foreground    | `--color-primary-foreground`                                                                | `#ffffff`                                                        | Text and icons on primary                        |
| Accent action         | `--color-brand-accent`                                                                      | `#00754a`                                                        | Primary button fills, active nav accent          |
| Gold                  | `--color-brand-gold`                                                                        | `#cba258`                                                        | Brand/gold accent                                |
| Secondary surface     | `--color-secondary`                                                                         | `#e2e6df`                                                        | Secondary controls                               |
| Secondary text        | `--color-secondary-foreground`                                                              | `#1e3932`                                                        | Text on secondary                                |
| Success surface       | `--color-success`                                                                           | `#d8ece4`                                                        | On-track and positive state fills                |
| Success text          | `--color-success-foreground`                                                                | `#006241`                                                        | Positive state text and saved icon               |
| Warning               | `--color-warning`                                                                           | `#fbbc05`                                                        | Deadline and warning accents                     |
| Destructive           | `--color-destructive`                                                                       | `#c82014`                                                        | Errors, blocked state, destructive actions       |
| Destructive emphasis  | `--color-destructive-emphasis` / `--color-destructive-emphasis-hover`                       | `#991b1b` / `#7f1d1d`                                            | Required marks and compact destructive controls  |
| Destructive text      | `--color-destructive-foreground`                                                            | `#ffffff`                                                        | Text on destructive                              |
| Overlay               | `--color-overlay`                                                                           | `rgba(0, 0, 0, 0.5)`                                             | Dialog/backdrop overlay                          |
| Selected neutral      | `--color-toggle-active`                                                                     | `#3f4a44`                                                        | Segmented control active state                   |
| Skeleton              | `--color-skeleton`                                                                          | `#d8ddd4`                                                        | Loading shimmer base                             |
| On-track chip         | `--color-chip-on-track-bg` / `--color-chip-on-track-text` / `--color-chip-on-track-border`  | `#d8ece4` / `#1e4a36` / `#4a9470`                                | Identity/status chip trio                        |
| At-risk chip          | `--color-chip-at-risk-bg` / `--color-chip-at-risk-text` / `--color-chip-at-risk-border`     | `#ede8d8` / `#504020` / `#987040`                                | Identity/status chip trio                        |
| Blocked chip          | `--color-chip-blocked-bg` / `--color-chip-blocked-text` / `--color-chip-blocked-border`     | `#ecdcda` / `#6a1e1a` / `#a84040`                                | Identity/status chip trio                        |
| Blocked status fill   | `--color-status-blocked-bg`                                                                 | `#fee2e2`                                                        | Blocked status background                        |
| At-risk status        | `--color-status-at-risk-bg` / `--color-status-at-risk-fg` / `--color-status-at-risk-border` | `#fef3c7` / `#78350f` / `#a07c30`                                | At-risk status background, text, border          |
| In-progress status    | `--color-status-in-progress-bg` / `--color-status-in-progress-fg`                           | `#e9eff3` / `#436079`                                            | Steel-blue progress state                        |
| Period scheduled      | `--color-period-scheduled-bg` / `--color-period-scheduled-fg`                               | `#e5e7eb` / `#374151`                                            | Scheduled lifecycle badge                        |
| Period published      | `--color-period-published-bg` / `--color-period-published-fg`                               | `#e8e0f0` / `#6b21a8`                                            | Published lifecycle badge                        |
| Period archived       | `--color-period-archived-bg` / `--color-period-archived-fg`                                 | `#f3f4f6` / `#6b7280`                                            | Archived lifecycle badge                         |
| Priority row          | `--color-priority-row-bg`                                                                   | `#faf6ee`                                                        | Priority record tint                             |
| Highlight shadow      | `--color-highlight-shadow`                                                                  | `rgba(0, 117, 74, 0.16)`                                         | Accent highlight halo                            |
| At-risk dot           | `--color-status-dot-at-risk`                                                                | `#d4a017`                                                        | Small status indicator                           |
| Decisions accent      | `--color-decisions-accent`                                                                  | `#4a7494`                                                        | Decision state kept distinct from success        |
| Stage DevOps          | `--color-stage-devops`                                                                      | `#6366f1`                                                        | JS-only stage token preserved in `:root`         |
| On-dark text          | `--color-on-dark`                                                                           | `#f2f0eb`                                                        | Text on deep brand surfaces                      |
| Landing deep          | `--pulse-deep` / `--pulse-mid` / `--pulse-tip`                                              | `#0c2620` / `#006241` / `#00754a`                                | Dark landing gradient; app-specific layer        |
| Landing author colors | `--slide-author-0` … `--slide-author-5`                                                     | `#d6e5dc`, `#d8e4f0`, `#e4dcee`, `#d5eae8`, `#e8e3d9`, `#f0dee3` | Pastel author identity colors                    |

The theme also defines reusable surface recipes: `--card-surface-border` is
`rgba(0, 0, 0, 0.1)`, `--card-surface-gradient` runs from white at 97%
opacity to white at 94%, and the paired `--card-surface-shadow` / hover
shadow provide card elevation. `--toolbar-band-gradient` is a translucent
white vertical gradient for chrome rather than a card.
The login primary action uses `--shadow-primary-cta`; app code must not restate
its brand-green shadow or the warm login hairline as literal color values.

The product uses the current light palette only. Deep brand surfaces use the
`--color-on-dark` text token where light text is required for contrast.

### Rules

- `--color-ring` and `--color-input` keep at least 3:1 on every light surface
  token. The base stylesheet rebinds the border tokens to `--color-input` on
  `input`, `textarea` and `select`, so a field names the same border token as a
  card and still gets the stronger boundary.
- Use the semantic token that matches the surface or state; generic surface
  coloring is not part of the current token contract.
- Brand green is the single forward-commit meaning. Neutral segmented active
  states use `--color-toggle-active`; reversal/lifecycle controls remain
  neutral or outlined.
- Empty panels use `--color-surface-empty`; solid elevated cards, tables, and
  skeleton containers use `--color-card`.
- Accent foregrounds are explicit light/dark foreground tokens; do not rely on
  browser fallback colors.

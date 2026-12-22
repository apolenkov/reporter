# WeeklyReport Design System

This document extracts the visual system already shipped by `packages/ui` and
`apps/web`. It is a source-of-truth description, not a new visual direction:
new UI should reuse these tokens and primitives before adding another local
value.

## 1. Atmosphere & Identity

WeeklyReport is a calm operational paper surface with editorial-industrial
character. The working UI is light, warm, and information-dense without being
harsh: pale sage paper, cream cards, forest-green actions, muted slate/amber
status cues, and a restrained grid texture. The signature is the contrast
between that quiet paper report shell and the landing hero's dark forest
gradient, dot grid, and thin gold horizon line. Brand green means a forward
commit action; neutral slate-green means selection or framing. The product uses
depth and hierarchy rather than a saturated dashboard rainbow.

## 2. Color

Moved to [docs/design/color.md](docs/design/color.md).

## 3. Typography

### Font stack

The root layout loads Fraunces and Onest through `next/font/google` and
puts their CSS variables on `<html>`:

- **Display**: `Fraunces` through `--font-display`, with `"Times New Roman",
serif` fallback. The landing `PulseMark` uses this for the WEEKLY/REPORT
  wordmark.
- **UI sans**: `Onest`, then `ui-sans-serif, system-ui,
sans-serif`, through `--font-sans`.
- **Mono**: `"Geist Mono", ui-monospace, monospace` through `--font-mono`.
  Geist Mono is used only when installed locally; the layout does not load it.

`body` uses `font-sans`, antialiasing, and `tracking-[-0.01em]`. The app
keeps the hierarchy compact rather than exposing a separate display-size scale:

| Surface              | Current size/weight evidence                                                                          | Usage                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Landing wordmark     | `.pulse-strong`: `clamp(4rem, 9vw + 1rem, 8.5rem)`, weight 560, line-height `.86`, tracking `-.025em` | Report hero focal mark                    |
| Landing eyebrow      | `.pulse-word`: `clamp(.95rem, 1vw + .5rem, 1.35rem)`, uppercase, `0.22em` tracking                    | WEEKLY label                              |
| Landing tagline      | `clamp(.9rem, .6vw + .7rem, 1.05rem)`, line-height `1.5`                                              | Rotating supporting copy                  |
| Page title           | Usually `text-2xl` (`1.5rem`) semibold with tight tracking                                            | Status Report and major shells            |
| Card/section heading | `text-lg` or `text-base` semibold                                                                     | Cards, accordions, dialogs                |
| Body                 | `text-sm` (`.875rem`) and `text-base` (`1rem`)                                                        | Controls and report content               |
| Metadata             | `text-xs` / `text-[11px]` / `text-[10px]`                                                             | Captions, stage labels, identity metadata |
| Slide display        | Owner title `text-xl` (`1.25rem`); row body `13px`; metadata `10–12px`                                | Slide deck canvas                         |

The system has intentional compact labels below 14px for metadata and status
chips; do not use those sizes for body copy or interactive labels.

## 4. Spacing & Layout

### Base and density

There is no bespoke `--space-*` variable family. Layout uses Tailwind CSS v4's
quarter-rem spacing scale (the practical base unit is 4px) plus CSS mechanics
such as `gap`, `clamp()`, intrinsic tracks, and viewport/container sizing.
Common current values are `gap-1.5` (6px) for control clusters, `gap-2` (8px)
for icon/label pairs, `gap-3` (12px) for card/header content, `gap-4` (16px)
for shell sections, and `p-5`/`p-6` (20/24px) for report/card surfaces.

### Page geometry

- The shared navigation and primary app frame use `max-w-7xl` (80rem / 1280px)
  with `px-4` (16px), `sm:px-6` (24px), and `lg:px-8` (32px).
- Report shells use vertical `space-y-4`; page headers wrap with `gap-4` and
  document actions stay in a labelled `DocumentActionGroup`.
- Context controls live in a separately bordered `ReportToolbar`: `px-2`,
  `py-1.5`, and `gap-1.5`. The toolbar and its labelled groups wrap at narrow
  widths so every action stays visible; a consumer may add an explicitly
  bounded inner scroll surface only when its content cannot reflow. Sticky
  toolbars use `top-0`, `z-20`, an opaque surface, and `shadow-md`.
- The default toolbar control height is `--toolbar-control-h: 2rem` (32px).
  Under `width < 48rem` (768px), it becomes `--touch-target-min: 44px`.
  Primary mobile controls explicitly use the 44px minimum.
- Dashboard queue actions use two stable component tokens:
  `--dashboard-summary-action-w: 5.5rem` for each summary-row action track and
  `--dashboard-detail-action-w: 9.25rem` for each expanded-row action cell.
  Both tiers use `--dashboard-action-h: var(--touch-target-min)` so labels,
  icons, pending copy, and disclosure state never change the outer geometry.
- Standard Tailwind breakpoints are used in components: `sm` 640px, `md`
  768px, `lg` 1024px, and `xl` 1280px. The CSS media query for toolbar density
  is explicitly below 48rem.
- Presentation uses the full available desktop report-frame width, with a 900px
  minimum width and a tokenized 360px minimum height. The canvas and its
  content-driven rows grow vertically when needed, so compact decks do not
  reserve poster-like blank space or clip complete record text. Slide canvases
  use 20px padding.
- The body has a layered white-to-transparent wash over a 32px square grid.
  `operational-paper-shell` adds a white vertical wash, 10rem green vertical
  rhythm, 2rem paper lines, and a quiet gold wash.

### Layout primitives

Use the existing spatial grammar: centered max-width frames, vertical stack
(`space-y-*`), flex cluster rows, responsive grids, sticky context bars, and
intrinsic `minmax(0, 1fr)` tracks. A toolbar may own horizontal scroll at
narrow widths; primary report content should reflow rather than clip.

## 5. Components

The shared layer has two component families: package primitives in
`packages/ui` and report/navigation primitives in `apps/web/src/shared/ui`.
The state contracts below describe what the current code already provides.

### Button and action controls

- **Structure**: native button or Radix `Slot` when `asChild` is requested.
- **Variants**: `default`, `destructive`, `outline`, `secondary`,
  `ghost`, and `link`; sizes `default`, `xs`, `sm`, `lg`, `touch`,
  `icon`, `icon-xs`, `icon-sm`, and `icon-lg`.
- **States**: hover fill/text, active press (`.btn-press` where used),
  `focus-visible` outline, `aria-invalid`, disabled opacity/cursor, and
  loading states owned by callers such as `SaveNowButton`.
- **Accessibility**: native keyboard semantics, visible focus ring, disabled
  pointer guard, decorative SVGs hidden from the accessibility tree, and 44px
  `touch`/mobile sizing.
- **Motion/layout**: compact rounded-md package buttons; report actions use
  rounded-pill clusters and flex-wrap rows. Within a Dashboard queue tier,
  controls fill the complete tokenized action cell and share one height;
  content length must not shrink or enlarge an individual control.

### Card and surface primitives

- **Structure**: `Card` with `CardHeader` and `CardContent`; report cards use
  the shared `.card-surface` utility.
- **Variants/states**: card, elevated card, gradient fill, hover shadow,
  skeleton, empty (`--color-surface-empty`), and error/alert content.
- **Spacing**: package card `gap-6`, `py-6`, `px-6`; report accordion
  surfaces use `p-5` headers and `px-5 pb-5 pt-2` bodies.
- **Accessibility/layout**: semantic heading/description slots are supplied by
  callers; cards stay in responsive grid/stack layouts and preserve content
  height under loading.
- **Motion**: hover `box-shadow` transition; skeleton shimmer for loading.

### Forms and selection

- **Structure**: `Label` + `Input`/`Textarea`/`Select` and shared
  `TabSearch` or `SearchInput` wrappers. Selects and menus are Radix
  primitives.
- **Variants/states**: placeholder, hover, focus-visible ring, invalid border
  and ring, disabled opacity/cursor, open/closed menu, selected/active option,
  and loading/error states at the form owner.
- **Spacing/accessibility**: controls use compact 32–36px desktop heights and
  a 44px mobile floor; labels, `aria-invalid`, `aria-describedby`, and
  keyboard listbox/dialog behavior are explicit.

### Dialog, sheet, and confirmation surfaces

- **Structure**: package `Dialog`/`DialogContent` uses a portal, overlay,
  labelled title/description, footer, and close button. Web
  `DialogSurface`/`ConfirmationDialog` provides a target/currentTarget
  backdrop guard, a portal, and `useDialogFocus`.
- **Variants/states**: default/destructive confirmation, open/closed overlay,
  pending actions that suppress dismissal, escape/close-button dismissal,
  focus trapping, and scrollable narrow dialogs.
- **Accessibility**: `role="dialog"` or `alertdialog`, `aria-modal`, explicit
  label/labelledby/describedby, visible close control, Escape support, and
  focus restoration are part of the current contract.
- **Motion/layout**: centered max-width surfaces, overlay fade, zoom/fade
  enter/exit, and responsive footer stacking.

### Report shell controls

- **`ReportToolbar` / `DocumentActionGroup`**: context controls are a
  labelled wrapping chrome row; document actions are a separate wrapping
  labelled group. At mobile widths every control remains visible without
  document-level horizontal overflow. The document-vs-context split keeps one
  forward primary.
- **`AccordionSection`**: card-surface accordion with title icon, optional
  badge/subtitle/actions, two synchronized toggles, `aria-expanded`,
  `aria-controls`, inert collapsed body, and a 300ms grid-row transition.
- **`SegmentedToggle` / `ViewModeToggle` / `ScopeToggle`**: pill track,
  neutral selected fill (`--color-toggle-active`), inactive muted text, and
  labelled group/radiogroup semantics. View links preserve open-in-new-tab.
- **`ToolbarIconButton` / `ArchiveToggle` / `LockBadge`**: compact round
  controls, required accessible names, visible focus rings, read-only/checked
  semantics, and Lucide icons.
- **`SaveNowButton`**: idle, pending, saved flash, error/retry states; saved
  flash lasts 1500ms and timers are cleaned up. Busy is the only transient
  accent-green toolbar exemption.
- **`MetaRow`**: author + stage chip cluster; empty stage list renders the
  explicit “All stages” chip and foreign ownership is announced as read-only.

### Feedback and data states

- **Alert/Toast**: `Alert` has default/destructive variants and
  `role="alert"`; `Toaster` maps success/info/warning/error/loading to Lucide
  icons and follows the current theme.
- **Badge**: pill labels with default/secondary/destructive/outline/ghost/link
  variants.
- **Skeleton/Progress**: shimmer placeholders and determinate progress bars;
  report/admin/slide skeletons mirror the eventual shell to reduce layout shift.
- **Empty/error**: empty surfaces use `--color-surface-empty`; query owners
  render labelled retry/error alerts rather than silent fallback content.

### Navigation

`NavBar` is a centered three-column grid with brand/identity left, desktop
links in the center, and the right rail. Desktop links are pill-shaped with an
active success/green fill; mobile navigation switches to a Radix Sheet with a
44px trigger. A 3px accent-green horizon line anchors the header, and all icon
only controls carry accessible names.

## 6. Motion & Interaction

| Interaction     | Current timing/effect                                                | Meaning                        |
| --------------- | -------------------------------------------------------------------- | ------------------------------ |
| Skeleton        | `skeleton-shimmer` 1.8s ease-in-out, background-position sweep       | Data is loading                |
| Scale entry     | `.animate-scale-in` 200ms ease-out, opacity + `scale(.95)`           | Dialog/surface appears         |
| Accordion       | `grid-template-rows` 300ms; chevron transform 300ms                  | Expand/collapse state          |
| Dialog/menu/tip | `animate-layer-in` 200ms, opacity + `scale(.95)`; closes at once     | Layer appears                  |
| Sheet           | `animate-sheet-in` 300ms from its edge; overlay `animate-overlay-in` | Panel arrives from its side    |
| Button press    | `.btn-press:active` `scale(.95)`                                     | Immediate press feedback       |
| Tagline cycler  | 3000ms visible, 250ms opacity fade                                   | Landing copy rotates           |
| Risk pulse      | `risk-pulse` 1.6s ease-in-out infinite, opacity + scale              | Active blocker draws attention |
| SDLC pulse      | `sdlc-pulse` 3s infinite, accent box-shadow                          | Empty/editable stage cue       |
| Toast loading   | Lucide loader `animate-spin`                                         | Pending async action           |

The current reduced-motion rule disables package layer, scale and skeleton
animations and button press transforms, restoring opacity and transform. Layers
have no exit animation: Radix would keep them mounted and delay focus return.
New motion must preserve that rule, use transform/opacity when the effect can be
composited, and remain tied to a state or affordance rather than decorative
motion.

## 7. Depth & Surface

The system uses a **mixed** strategy:

1. **Tonal paper**: `--color-background` plus the body grid and
   `operational-paper-shell` gradients establish a quiet page plane.
2. **Card material**: `.card-surface` combines a 1px translucent border, a
   white two-stop gradient, and a three-layer soft shadow. Hover adds a slightly
   larger shadow; it does not recolor the card.
3. **Chrome**: report toolbars use a translucent white gradient and subtle
   border; sticky toolbars become opaque and gain `shadow-md` so content cannot
   bleed through. Segmented controls use a neutral dark-slate active capsule.
4. **Modal layers**: from bottom to top, `--layer-sticky: 20`,
   `--layer-popover: 50` and `--layer-overlay: 50`, `--layer-dialog: 100`,
   `--layer-menu: 110`, `--layer-tooltip: 120`, `--layer-toast: 130`. Page
   popovers stay below the dialogs they open; menus also work inside a dialog.
   Dialog/popover surfaces use `--color-popover`/`--color-background` with
   `shadow-lg`/`shadow-xl`.
5. **Brand depth**: the landing panel uses a dark forest multi-stop gradient,
   radial shading, a 32px dot grid, and a fine gold horizon line. This is the
   signature focal surface, not a generic flat hero.

Corners step up from `--radius-xs` to `--radius-2xl` (4, 8, 10, 12, 16, 20px);
`--radius` equals the `lg` step and `--radius-pill` is for compact controls.

Do not replace these layers with a single flat fill or a one-off shadow. Do not
use primary green as a decorative background when the control is not a forward
action.

## 8. Accessibility constraints

### Constraints

- Target WCAG 2.2 AA: body text requires a 4.5:1 contrast floor, large text
  3:1, and UI boundaries/focus indicators 3:1 where the criterion applies.
  The token contract intentionally pairs white
  `--color-primary-foreground` with green primary fills and white destructive
  foreground with `--color-destructive`; verify any new token pair rather than
  assuming it.
- Every interactive control must be keyboard reachable and expose a visible
  focus-visible treatment. The base stylesheet draws a 2px `--color-ring` outline
  with a 2px gap; a control that removes it must supply its own ring;
  report controls require `aria-label` or visible text; decorative icons use
  `aria-hidden="true"`.
- Dialogs must expose role, modal state, name/description, Escape or close-button
  dismissal, and focus management. Accordions and toggles must expose their
  expanded/pressed/checked state and control relationship.
- Touch targets use the 44px minimum below the mobile density breakpoint.
  Primary mobile actions, navigation triggers, search, and dialog actions must
  not fall below that floor.
- Loading, empty, and error states are explicit in
  the DOM (`role="status"`, `role="alert"`, `aria-busy`, or
  `aria-disabled`) and must not be conveyed by color alone.
- Respect `prefers-reduced-motion: reduce`; never add essential meaning that
  exists only in animation. Keep copy plain and preserve the skip-to-content
  link in the root layout.
- Focused product tests verify semantic accessibility behavior. Changed UI
  surfaces also receive direct keyboard, focus and contrast review when the
  product risk warrants it.

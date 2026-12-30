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
gradient and dot grid. Brand green means a forward commit action; neutral
slate-green means selection or framing. The product uses depth and hierarchy
rather than a saturated dashboard rainbow.

## 2. Color

The palette and every semantic colour token are listed with their exact values
in [docs/design/color.md](docs/design/color.md). Raw colour values live only in
`packages/ui/src/styles/theme.css` (except the print sheet and HTML e-mails,
which keep literal paper/ink colours).

## 3. Typography

### Font stack

- **UI sans**: `Onest`, then `ui-sans-serif, system-ui, sans-serif`, through
  `--font-sans`. The root layout loads it with Cyrillic and Latin subsets and
  `body` sets it, so components do not repeat the family.
- **Display**: `Literata` through the `font-display` class, with
  `"Times New Roman", serif` fallback. Only the sign-in/landing page loads it,
  for the `PulseMark` wordmark and the sign-in headings. Page titles inside the
  application use Onest.
- **Mono**: `"Geist Mono", ui-monospace, monospace` through `--font-mono`.
  Geist Mono is used only when installed locally; no route loads it.

The root layout loads Onest with the `cyrillic` and `latin` subsets and puts its
variable on `<html>`; `body` uses `font-sans`, antialiasing and
`tracking-[-0.01em]`. The standalone print page and PDF own their type sizes
and set Onest explicitly through `--font-onest`.

### Type scale

`theme.css` keeps the Tailwind sizes from `xs` to `2xl`, adds `compact` and
removes the larger ones, so a class outside the scale produces no CSS.

| Class          | Size | Use                                                                        |
| -------------- | ---- | -------------------------------------------------------------------------- |
| `text-xs`      | 12px | Badges, chips, counters, timestamps, uppercase labels and other captions   |
| `text-compact` | 13px | Button and link labels in dense rows, field hints, errors, slide rows      |
| `text-sm`      | 14px | Record text, notes, comments, table cells, form fields and default buttons |
| `text-base`    | 16px | Card and section headings, larger body text                                |
| `text-lg`      | 18px | Dialog, tab and table-section headings                                     |
| `text-xl`      | 20px | Slide titles, sign-in, assistant and AI settings headings                  |
| `text-2xl`     | 24px | Page titles and dashboard totals                                           |

- A meeting slide is one drawing: `text-scene` is its root size and grows with the
  slide, and the `text-scene-*` steps are shares of it. No other screen uses them.
- On a phone the title of the lead week is `text-lg`, and the titles of the
  head dashboard and of one report are `text-xl`; from `md` all are `text-2xl`.
- Never use an arbitrary size such as `text-[13px]`; lint rejects it. 12px is the floor, and body copy or a control
  label never uses it. Only the locale switcher, the development role switcher
  and SDLC stage chips keep 12px labels.
- `tabular-nums` belongs to numeric table columns only. Onest gives a tabular
  "1" the width of a "0", so a lone "10" in a badge reads as "1 0".
- The sign-in wordmark is lettering outside the scale: `.pulse-word`
  `clamp(.95rem, 1vw + .5rem, 1.35rem)`, weight 420, and `.pulse-strong`
  `clamp(4rem, 9vw + 1rem, 8.5rem)`, weight 560.
- The print page and PDF keep their own sizes outside the screen scale; the
  print shell sets Onest through `--font-onest`.

## 4. Spacing & Layout

### Base and density

There is no bespoke `--space-*` variable family. Layout uses Tailwind CSS v4's
quarter-rem spacing scale (the practical base unit is 4px) plus CSS mechanics
such as `gap`, `clamp()`, intrinsic tracks, and viewport/container sizing.
Common current values are `gap-2` (8px) for control clusters and icon/label
pairs, `gap-3` (12px) for card/header content, `gap-4` (16px)
for shell sections, and `p-5`/`p-6` (20/24px) for report/card surfaces.

Classes carry no px values: a size comes from the spacing scale (`h-4.5` is
18px), a token, or rem inside the brackets, so it follows the reader's text
size. ESLint rejects px in brackets, raw and Tailwind palette colours, a class
that neither Tailwind nor a stylesheet defines, and a `var(--…)` nobody
declares; Stylelint applies the colour and custom-property rules to CSS.

### Page geometry

- The shared navigation and primary app frame use `max-w-7xl` (80rem / 1280px)
  with one edge token `--app-gutter`: 28px from `width >= 48rem` (768px) and
  12px below it, on the header row and on every page container alike.
- The application header row keeps the `--app-header-h` height: 60px from
  768px, 54px below it. The 1px quiet hairline and the 3px accent overlay its
  bottom edge instead of adding to it, so both header modes measure the same
  box on every page; a large reader font grows the row and nothing clips.
- Every page with a heading uses `app-page-frame` (`--app-page-indent: 1.5rem` below
  the header row and the `--app-gutter` edge) and the h1 carries `app-page-heading`
  (24px semibold with a 2rem line height). A heading shares the vertical center
  of its row with 44px controls. Without controls its top edge sits at 84px on
  wide screens and 78px on phones at the default font size. The block below
  the page header hangs one `--app-heading-gap: 1.5rem` below it via `app-page-stack`.
- Report shells stack their page header and content with `app-page-stack`; page
  headers wrap with `gap-4` and document actions stay in a labelled
  `DocumentActionGroup`.
- Context controls live in a separately bordered `ReportToolbar`: `px-2`,
  `py-1.5`, and `gap-2`. The toolbar and its labelled groups wrap at narrow
  widths so every action stays visible; a consumer may add an explicitly
  bounded inner scroll surface only when its content cannot reflow. Sticky
  toolbars use `md:sticky md:top-0 md:z-20` (the `--layer-sticky` level), an
  opaque surface, and `md:shadow-md`.
- The default toolbar control height is `--toolbar-control-h: 2rem` (32px).
  Under `width < 48rem` (768px), it becomes `--touch-target-min: 44px`.
  Primary mobile controls explicitly use the 44px minimum.
- Actions in an expanded dashboard queue row use `--dashboard-detail-action-w: 14rem`
  and `--dashboard-action-h: var(--touch-target-min)`, so labels, icons, pending
  copy and disclosure state never change the outer geometry.
- Standard Tailwind breakpoints are used in components: `sm` 640px, `md`
  768px, `lg` 1024px, and `xl` 1280px. The CSS media query for toolbar density
  is explicitly below 48rem.
- Presentation uses the full available desktop report-frame width, with a 900px
  minimum width at `lg` and above and a tokenized 360px minimum height. The
  canvas and its content-driven rows grow vertically when needed, so compact
  decks do not reserve poster-like blank space or clip complete record text.
  Slide canvases use 20px padding.
- The body has a layered white-to-transparent wash over a 32px square grid.
  `operational-paper-shell` adds a white vertical wash, 10rem green vertical
  rhythm, 2rem paper lines, and a quiet gold wash.

### Lead weekly report

Use the same layout on the previous week, the draft and the review.

- Give each card a 16px inset and leave 16px between cards. Use the spacing
  scale, `4` for these gaps and `2` (8px) between neighbouring controls,
  between text and its explanation, and between a label and its field.
- Use [WeekRecordRow](apps/web/src/shared/ui/layout/week-record-row.tsx)
  for work, risks, decisions and the carry list, including loading rows.
  Put the text first and its explanation directly below. Keep priority with
  the last word. Status and actions share the right edge. On a narrow row
  they follow the text on one line, with room for labels to wrap at large
  text sizes. Keep this order in the markup and in keyboard navigation.
- Align the outer edit button with the card disclosure. Place delete one
  target to its left. Use `--touch-target-min` for icon controls. A count
  appearing or disappearing must leave the header height unchanged for
  names with the same line count.
- Keep each list, its status and all its actions under its own entry field.
  Keep the divider between the two weeks even when one list is empty.
  Keep each date together when the range wraps. Reserve the same badge
  width on every tab and room for the widest active label from first paint.
- Use the background tone for a unit heading, the muted surface for the
  previous week and the card surface for the two working columns. Separate
  neighbouring lists with a subtle rule and cards with a small shadow.
  Keep the name, status and counts on one line where they fit. A reason
  or history below a title must leave its status aligned with the title.
- Keep the text width stable during editing. Show the status name on hover
  and focus. A tap on a read-only status explains it. A question mark opens
  the status menu with the missing status explained first. The adjacent arrow
  opens all choices. Keep status and pencil aligned as comment counts change.
- The column sets the week. Move an item with the explicit arrow. The three
  editors share the popover background, 16px insets and a consistent save
  bar. Align fields in pairs on wide screens and stack them on phones.
  Name the selected stages next to the stage label. On a wide screen, give
  status its own row and align pause reason with next step in the row below.
  Keep header actions beside the name or on their own line when space runs out.
- Show an issue where the lead can fix it. Count blockers on the review tab,
  explain the blocked submission on its button and link only to corrections
  unavailable in the open rows. Folding a card restores links to hidden
  corrections. Omit an unavailable previous week from the individual cards.

### Layout primitives

Use the existing spatial grammar: centered max-width frames, vertical stack
(`space-y-*`), flex cluster rows, responsive grids, sticky context bars, and
intrinsic `minmax(0, 1fr)` tracks. A toolbar may own horizontal scroll at
narrow widths; primary report content should reflow rather than clip.

## 5. Components

The shared layer has two families: package primitives in `packages/ui` and
application-wide report/navigation primitives in `apps/web/src/shared/ui`.
The state contracts below describe what the current code already provides.

### Shared inventory: packages/ui

- Styles and helpers: `styles/globals.css` imports `theme.css` and
  `utilities.css`; `lib/utils.ts` exports `cn`; `lib/ui-text.tsx` exports
  `UiTextProvider` and `useUiText` for the few built-in words.
- `button`: `Button`; `badge`: `Badge`.
- `card`: `Card`, `CardHeader`, `CardContent`.
- `forms/field`: `Field`, `useFieldControl`; `forms/controls`: `Input`,
  `Textarea`, `Select`, `Checkbox`, `Switch`; `growing-textarea`: `GrowingTextarea`.
- `data/table`: `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableCell`;
  `data/states`: `EmptyState`, `ErrorState`.
- `dialog`: `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`,
  `DialogDescription`, `DialogBody`, `DialogFooter`; `alert-dialog`: Radix
  `AlertDialog`; `sheet/sheet`: `Sheet`, `SheetTrigger`, `SheetContent`,
  `SheetHeader`, `SheetTitle`, `SheetDescription`; `sheet/tabs`: `Tabs`,
  `TabsList`, `TabsTrigger`, `TabsContent`; `sheet/toggle-group`: `ToggleGroup`,
  `IconToggle`; `sheet/segmented-choice`: `SegmentedChoice`;
  `sheet/tooltip`: `TooltipProvider`, `Tooltip`,
  `TooltipTrigger`, `TooltipContent`; `sheet/sonner`: `Toaster`;
  `sheet/skeleton`: `Skeleton`.
- `dropdown-menu`: `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`,
  `DropdownMenuItem`, `DropdownMenuLabel`, `DropdownMenuSeparator`; `popover`:
  `Popover`, `PopoverAnchor`, `PopoverTrigger`, `PopoverContent`; `separator`:
  `Separator`; `alert`: `Alert`, `AlertTitle`, `AlertDescription`.

### Shared inventory: apps/web/src/shared/ui

- `auth-runtime`: `IfRole`, `RoleGate`, `ForbiddenPage`, `QueryErrorBoundary`.
- `role-switcher`: `DevRoleSwitcher`.
- `navigation`: `NavBar`, `DesktopNav`, `MobileNav`, `MobileNavLinks`,
  `NavBrand`, `NavIcon`, `NavRightRail`, `NavLogoutButton`, `LeadReportNavBar`,
  `NavLinkMarkBadge`, plus `nav-links`, `nav-active` and `nav-bar-model`.
- `report-shell`: `AccordionSection`, `ArchiveToggle`, `LockBadge`, `MetaRow`,
  `Rail`, `RecordSummary`, `ReasonTooltip`, `HintTooltip`; `report-breadcrumb`:
  `ReportBreadcrumb`, `ReportToolbar`, `StickyWeekTabsProvider`,
  `DocumentActionGroup`, `SaveNowButton`,
  `RotatingChevron`; `segmented-toggle`: `SegmentedToggle`, `ViewModeToggle`,
  `ToolbarIconButton`, `useReportShellUrlState`, `segmentClassName`.
- `tabs`: `TabHeader`, `TabSearch`, `TabFilter`, `TabPrimaryButton`,
  `TabCountParts`, `TabCountPill`.
- `dialogs`: `FormDialog`, `ConfirmationDialog`, `ConfirmDeleteDialog`,
  `DocumentBodyPortal`, `useDiscardGuard`,
  `usePendingFocusPark`, `ConfirmationOutcome`, `useConfirmLabel`.
- `forms`: `Form`, `ChoiceChipRow`, `RecordTextareaField`, `RecordDialogFooter`,
  `ReopenRespondForm`, `OfflineActionStatus`, plus field validation helpers.
- `feedback`: `PageState`, `ReportNotFoundState`, `NoPeriodState`, `LoadProblem`,
  `StaleDataNotice`, `RecordOmissionNotice`, `ReviewCommentList`,
  `SlideStatusBadge`, `StatusGlyph`, `UnbackedMarkNote`,
  `SdlcTooltipProvider`, plus `revealAndFocus` and review focus helpers.
- `search`: `SearchInput`, `SearchResultsDropdown` and the search controller
  utilities; `row-actions`: `RowActions`; `settings`: settings mutation hook and
  revalidation helper; `icons`: `PlusIcon`, `EditIcon`, `DeleteIcon`,
  `CheckIcon`; `layout`: `responsiveBoardGridClassName`, `FoldedGroup`.

### Button and action controls

- **Structure**: native button or Radix `Slot` when `asChild` is requested.
- **Variants**: `default` (one per view: the forward action), `outline`,
  `secondary`, `ghost`, `link`, `destructive` and `destructive-outline`;
  `bare` has no paint and serves rows, tiles, disclosures and chips.
- **Sizes**: `default` 36px, `sm` 32px, `xs` 24px, `icon`, `icon-sm`; all grow
  to 44px below `md`. `touch` and `icon-touch` are 44px everywhere; `none`
  carries no size.
- **States**: hover fill/text, active press, `focus-visible` outline,
  `aria-invalid`, disabled opacity/cursor. `busy` shows a spinner, keeps focus
  and ignores further clicks.
- **Accessibility**: native keyboard semantics, visible focus ring, disabled
  pointer guard, decorative SVGs hidden from the accessibility tree, and 44px
  `touch`/mobile sizing.
- **Motion/layout**: every painted button is a pill; report actions sit in
  flex-wrap rows. Within a Dashboard queue tier, controls fill the complete
  tokenized action cell and share one height; content length must not shrink or
  enlarge an individual control.

### Card and surface primitives

- **Structure**: `Card` with `CardHeader` and `CardContent`; report cards use
  the shared `.card-surface` utility.
- **Variants/states**: card, elevated card, gradient fill, hover shadow,
  skeleton, empty (`--color-surface-empty`), and error/alert content.
- **Spacing**: package card `gap-6`, `py-6`, `px-6`; report accordion surfaces
  use `p-5` headers and `px-5 pb-5 pt-2` bodies.
- **Accessibility/layout**: semantic heading/description slots are supplied by
  callers; cards stay in responsive grid/stack layouts and preserve content
  height under loading.
- **Motion**: hover `box-shadow` transition; skeleton shimmer for loading.

### Forms and selection

- **Structure**: package `Field` joins label, hint, error and control; `Input`,
  `Textarea` and `Select` pick up its ids and state through
  `useFieldControl`; `Switch` stands outside a `Field`, so its caller names it.
  Shared web wrappers include `TabSearch`, `SearchInput`,
  `RecordTextareaField` and `ChoiceChipRow`; `Select` is the native
  list, menus are Radix primitives, and `GrowingTextarea` grows with its content.
- **Variants/states**: placeholder, hover, focus-visible ring, invalid border
  and ring, disabled opacity/cursor, open/closed menu, selected/active option,
  and loading/error states at the form owner.
- **Spacing/accessibility**: `Input`, `Textarea` and `Select` use 16px text and
  a 44px touch floor on phones, dropping to a 36px desktop height where
  compact; `Switch` keeps a compact track inside a larger touch area. Labels,
  `aria-invalid`, `aria-describedby`, and keyboard listbox/dialog behavior are
  explicit.

### Dialog, sheet, and confirmation surfaces

- **Structure**: package `Dialog`/`DialogContent` uses a portal, overlay,
  labelled header/title/description, scrollable `DialogBody`, footer, and close
  button; `Sheet` mirrors it from a screen edge. Web `FormDialog`
  composes it for editors: pending lock, one close path, Ctrl/Cmd+Enter;
  `ConfirmationDialog` and `ConfirmDeleteDialog` compose the package dialog
  with pending focus handling.
- **Variants/states**: default/destructive confirmation, open/closed overlay,
  pending actions that suppress dismissal, escape/close-button dismissal,
  focus trapping, and scrollable narrow dialogs.
- **Accessibility**: `role="dialog"` or `alertdialog`, `aria-modal`, explicit
  label/labelledby/describedby, visible close control, Escape support, and
  focus restoration are part of the current contract.
- **Motion/layout**: centered max-width surfaces, overlay fade, zoom/fade
  enter, and responsive footer stacking; layers have no exit animation.

### Report shell controls

- **`ReportToolbar` / `DocumentActionGroup`**: context controls are a labelled
  wrapping chrome row; document actions are a separate wrapping labelled group.
  At mobile widths every control remains visible without document-level
  horizontal overflow. The document-vs-context split keeps one forward primary.
- **`AccordionSection`**: card-surface accordion with title icon, optional
  badge/subtitle/actions, two synchronized toggles, `aria-expanded`,
  `aria-controls`, inert collapsed body, and a 300ms grid-row transition.
- **`SegmentedToggle` / `ViewModeToggle`**: pill track, neutral
  selected fill (`--color-toggle-active`), inactive muted text, and labelled
  group/radiogroup semantics. View links preserve open-in-new-tab.
- **`ToolbarIconButton` / `ArchiveToggle` / `LockBadge`**: compact round
  controls, required accessible names, visible focus rings, read-only/checked
  semantics, and Lucide icons.
- **`SaveNowButton`**: idle, pending, saved flash, error/retry states; saved
  flash lasts 1500ms and timers are cleaned up. Busy is the only transient
  accent-green toolbar exemption.
- **`MetaRow`**: author + stage chip cluster; an empty stage list renders
  nothing, and foreign ownership is announced as read-only.

### Feedback and data states

- **Alert/Toast**: `Alert` has default/destructive variants; calm messages use
  `role="status"` and the destructive variant uses `role="alert"`. `Toaster`
  maps success/info/warning/error/loading to Lucide icons. Plain and success
  toasts take theme tokens; info, warning and error keep the light colors in
  both themes.
- **Status badges**: `SlideStatusBadge` renders the canonical status glyph,
  label and token tone; `UnbackedMarkNote` discloses a red or yellow mark
  without a covering risk beside the status.
- **Skeleton/loading**: package `Skeleton` uses the shimmer utility;
  report/admin/slide skeletons mirror the eventual shell to reduce layout
  shift.
- **Empty/error**: package `EmptyState` says what is missing and what to do
  next; `size="compact"` is for a one-line note inside a section or column.
  `ErrorState` names the failure and offers Retry. Shared web `PageState`,
  `ReportNotFoundState`, `NoPeriodState`, `LoadProblem` and `StaleDataNotice`
  cover page-level states and recoverable reads.
- **Forms**: shared `Form` shows errors at the fields after an attempt to save
  and focuses the first invalid one; `Field` and the controls above carry the
  field-level contract.
- **Notifications**: `Toaster` is fixed at bottom-center; an error stays until
  it is closed.

### Navigation

`NavBar` is a `max-w-7xl` grid: brand/identity left, desktop links in the center
at `xl`, and the right rail; below `xl` the right rail leads to the mobile Radix
Sheet with a 44px trigger. Desktop links are pill-shaped with an active
`--color-success` fill and `--color-brand-accent` text; mobile active links use
`--color-toggle-active`. A 3px `--color-brand-accent` line anchors the header,
and all icon-only controls carry accessible names.

Both header modes lay their row out through the stylesheet class
`app-header-row`: one height, one page edge, and one menu place — below `xl`
the brand column and the rail, at `xl` a fixed brand column wide enough for the
name on one line, the links next to it, and the actions taking the rest.

Pages that show one week or one dashboard use the quiet header: the lead week,
the head dashboard, one report of the head or the administrator, and one report
of the viewer. It is one row with a 1px `--color-border` line below, text links
instead of pills, and language, theme and Sign out inside the menu that the
user's name opens; below `xl` the Menu button opens the same menu. A report in
the slides mode keeps the usual header.

## 6. Motion & Interaction

| Interaction     | Current timing/effect                                                | Meaning                        |
| --------------- | -------------------------------------------------------------------- | ------------------------------ |
| Skeleton        | `skeleton-shimmer` 1.8s ease-in-out, background-position sweep       | Data is loading                |
| Scale entry     | `.animate-scale-in` 200ms ease-out, opacity + `scale(.95)`           | Dialog/surface appears         |
| Accordion       | `grid-template-rows` 300ms; chevron transform 300ms                  | Expand/collapse state          |
| Dialog/menu/tip | `animate-layer-in` 200ms, opacity + `scale(.95)`; closes at once     | Layer appears                  |
| Sheet           | `animate-sheet-in` 300ms from its edge; overlay `animate-overlay-in` | Panel arrives from its side    |
| Button press    | `.btn-press:active` `scale(.95)`                                     | Immediate press feedback       |
| Landing tagline | one random phrase per page load; no cycling                          | Quiet landing copy             |
| Risk pulse      | `risk-pulse` 1.6s ease-in-out infinite, opacity + scale              | Active blocker draws attention |
| SDLC pulse      | `sdlc-pulse` 3s infinite, accent box-shadow                          | Empty/editable stage cue       |
| Toast loading   | Lucide loader `animate-spin`                                         | Pending async action           |

The reduced-motion rules disable package layer, scale and skeleton animations,
`risk-pulse`, and button press transforms, restoring opacity and transform;
the SDLC pulse carries `motion-reduce:animate-none`. Layers have no exit
animation: Radix would keep them mounted and delay focus return. New motion
must preserve that rule, use transform/opacity when the effect can be
composited, and remain tied to a state or affordance rather than decorative
motion.

## 7. Depth & Surface

The system uses a **mixed** strategy:

1. **Tonal paper**: `--color-background` plus the body grid and
   `operational-paper-shell` gradients establish a quiet page plane.
2. **Card material**: `.card-surface` combines a 1px translucent border, a
   white two-stop gradient, and a three-layer soft shadow. Hover adds a slightly
   larger shadow; it does not recolor the card.
3. **Chrome**: report toolbars use a translucent `--color-surface-hover` fill and
   a subtle border; sticky toolbars become opaque and gain `shadow-md` so content cannot
   bleed through. Segmented controls use a neutral dark-slate active capsule.
4. **Modal layers**: from bottom to top, `--layer-sticky: 20`,
   `--layer-popover: 50` and `--layer-overlay: 50`, `--layer-dialog: 100`,
   `--layer-menu: 110`, `--layer-tooltip: 120`, `--layer-toast: 130`. Page
   popovers stay below the dialogs they open; menus also work inside a dialog.
   Popovers, menus and dialogs use `--color-popover`, with `shadow-md` for
   popovers and menus (`shadow-lg` for row menus) and `shadow-xl` for dialogs;
   sheets use `--color-background` with `shadow-lg`.
5. **Brand depth**: the landing panel uses a dark forest multi-stop gradient,
   radial shading, and a 32px dot grid. This is the signature focal surface, not
   a generic flat hero.

### Radius tokens

| Token           | Value      | Size | Use                                                  |
| --------------- | ---------- | ---- | ---------------------------------------------------- |
| `--radius-xs`   | `0.25rem`  | 4px  | Tight inset corners and small marks                  |
| `--radius-sm`   | `0.5rem`   | 8px  | Compact fields and inline panels                     |
| `--radius-md`   | `0.625rem` | 10px | Standard controls and small cards                    |
| `--radius-lg`   | `0.75rem`  | 12px | Cards, dialogs and the `--radius` alias              |
| `--radius-xl`   | `1rem`     | 16px | Larger card surfaces                                 |
| `--radius-2xl`  | `1.25rem`  | 20px | Large panels                                         |
| `--radius-pill` | `3.125rem` | 50px | Pills, compact buttons, chips and segmented controls |

`--radius` equals the `lg` step. Do not replace these layers with a single flat
fill or a one-off shadow. Do not use primary green as a decorative background
when the control is not a forward action.

## 8. Accessibility constraints

### Constraints

- Target WCAG 2.2 AA: body text requires a 4.5:1 contrast floor, large text
  3:1, and UI boundaries/focus indicators 3:1 where the criterion applies.
  The token contract pairs `--color-primary-foreground` with primary fills and
  `--color-destructive-foreground` with `--color-destructive`: white text in the
  light theme, near-black in the dark one; verify any new token pair rather than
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

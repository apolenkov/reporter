## Why

On the lead's report screen the first viewport is filled with service text: the same read-only state is
repeated several times, there is no submission deadline, the stage legend is always open, and a second
heading pushes the first record below the fold. The period navigator hides an unavailable arrow, the
report/slides switch is buried on wide screens, and a failed slides load talks about a missing section
instead of the failed load.

## What Changes

- The lead report header shows one lifecycle state line and, below it, the deadline with the time left,
  formatted on the organization's clock. The deadline line appears only for a draft or a returned section,
  and comes from the period data the lead screen already loads. The visible read-only duplicate is removed
  while the reason stays available; submission and publication dates use the same organization clock.
- The stage legend collapses under a named button, the duplicate overview heading and excess spacing go,
  and the overview headings and collapse order match the visual order.
- The submit confirmation puts "Set statuses first" on par with promotion when product, activity or
  own stage statuses are unset, focuses it on open, and names every item that would be promoted.
- The period navigator dims an unavailable `aria-disabled` arrow like a disabled one, keeps its click
  explanation in Slides too, uses a short date label on a phone while keeping the full date as the
  option's accessible name.
- On wide screens Report/Slides stays available beside the overview toolbar; on phones it stays in View
  options with a shared pill-shaped trigger.
- Slides that fail to load show a slides-specific state with Retry and Open report and a level-two
  error heading under the page's single h1; the missing-section text appears only when the section is
  absent.
- Sticky week tabs contribute their height to `--sticky-toolbar-offset`, the toolbar observes the tabs
  element directly, and `scroll-padding-top` applies at every width only on pages with a sticky toolbar.
- On narrow report toolbars the week selector fills its own full-width row and the previous/next
  arrows and archive switch share the next row, the same way on the lead report, lead slides, head
  report and viewer report.
- The lead slides format toggle uses the shared segmented toolbar track height so it matches the
  neighbouring scope and view-mode groups.
- The three lead guided step cards share one height on desktop and keep each badge to the right of
  its text when there is room.

## Non-goals

- Guided weekly flow steps and the overview week grid layout.
- New server procedures or admin screens.
- Changing autosave, submission, publication or reopen semantics.

## Impact

- Specs: `lead-status-overview`, `report-toolbar-layout`, `lead-overview-responsive-shell`,
  `lead-form-data-loading`.
- Web: lead report overview header, toolbar controls, period navigator, overview status sections, submit
  confirmation dialog, slides load recovery, app styles and sticky toolbar measurement.
- Shared and API: the period history response carries each period's deadline and the organization time
  zone; its mapper fills both.

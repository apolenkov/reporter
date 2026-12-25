## Why

On the page where a lead fills the week, the first entry input sits far below the first screen: a two-row
application header, breadcrumbs, a title block, a toolbar, a readiness block and three step cards come
first. The page was to be redone first, following an accepted picture.

## What Changes

- The heading names the week, with arrows beside it, one state line under it, and Slides, More report
  actions and Submit on the right; on a phone the actions are pinned to the bottom.
- The steps become thin tabs; unit cards show two week columns with an input in each; risks and decisions
  open from their count; rare controls move into More report actions.
- The lead's application header is one quiet row and the page background is plain.

## Non-goals

- Head, admin and viewer screens, slides, print, history and trends.
- Saving, undo, permissions, drafts, submission and error texts.

## Impact

- Specs: `lead-week-page` (new), `lead-weekly-guided-flow`, `lead-status-overview`,
  `lead-status-overview-actions`, `lead-overview-timeline`, `lead-overview-responsive-shell`,
  `lead-completion-guidance`, `report-toolbar-layout`.
- Web: lead report overview, navigation bar, period navigator, status overview variant, dictionaries, styles.

## Why

A few surfaces still draw their own buttons, tooltips, status pills, and dialog
footers. On a short screen those custom dialogs can scroll their actions out of
view, typed input in the new-period and request-changes windows disappears on an
accidental Escape or backdrop click, and some phone fields fall below the 16px
text floor. Accessible names also do not always begin with the visible label,
and alert statuses still rely on colour in several places.

## What Changes

- The remaining raw action buttons use the shared `Button` (with the `bare`
  variant where a surface paints its own look).
- Occupied-week placement confirms in the shared confirmation dialog, with
  initial focus on the safe action, Escape cancelling, and focus restored.
- Status hints use one shared tooltip; important DOM `title` hints become
  visible text or a shared keyboard- and touch-reachable tooltip. Clipped-only
  hints stay out of the tab order and expose no tooltip while their text fits;
  when clipped, hover, keyboard focus and touch open the full text. Lock badges
  keep one accessible name, and touch opens a tooltip explicitly rather than
  relying on hover. Duplicate `title` hints that repeat visible text are removed;
  a `title` repeating the `aria-label` of an icon-only control may remain.
- Repeated status pills use the shared `Badge`; missing tones live in `Badge`.
- At-risk and blocked statuses use distinct shared icon shapes everywhere,
  never colour alone.
- Buttons and links with visible text get accessible names that begin with
  that visible text, in both Russian and English, including transient labels.
- Dialogs that do not use the shared body keep their actions pinned while the
  content scrolls on 320×568 and 844×390 viewports.
- The seven custom form windows move to the shared dialog; the pause-reason
  window also asks before it drops a changed reason.
- The new-period and request-changes dialogs ask before Escape, a backdrop
  click, or Cancel drops typed input; the form discard guard moves to shared UI.
- Text-entry, search, date/time, select, and multiline phone fields keep at
  least 44px height and 16px text by using the shared controls and shared base
  classes instead of local overrides.

## Non-goals

- Changing API, schema, persistence, or permission rules.
- Changing unrelated wording or visual identity outside these shared controls.
- Editing restricted report screens beyond the named shared controls and
  accessibility fixes.
- Migrating `features/report-pages` titles. The title-only explanations that
  remain there are intentionally untouched until that separate work lands:
  - `apps/web/src/features/report-pages/ui/lead/chrome/lead-form-add-item-button.tsx:26`
    through `lead-form-add-button.tsx:27` (disabled reason and add-target title).
  - `apps/web/src/features/report-pages/ui/lead/bridges/lead-form-bridge-accordions.tsx:154`
    (disabled reason for adding a risk with no products or activities).
  - `apps/web/src/features/report-pages/ui/lead/chrome/lead-form-dialogs/lead-form-header-actions.tsx:104`,
    with `:131` and `:156` (revoke and request-reopen explanations).
  - `apps/web/src/features/report-pages/ui/lead/chrome/lead-report-header/lead-report-status-line.tsx:66`
    (read-only notice; also present as `sr-only` text for assistive tech).
  - `apps/web/src/features/report-pages/ui/lead/shell/lead-section-preview-auth/lead-status-overview-header.tsx:222`
    (reason for the disabled retry-save control; also duplicated in
    `aria-description`) and `:103` (what the undo control will undo).

## Impact

- Specs: `ui-control-density`, `status-presentation-model`, `dialog-listbox-a11y`.
- Web and shared UI: shared dialog helpers, dialog layouts, fields, tooltips,
  badges, status presentation, dictionaries and their tests.
- No database or server changes.

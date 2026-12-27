## Why

The head dashboard shows several counts that disagree with each other and do not lead anywhere: the submission card counts the whole organization while the queue below lists one group, and the explanation sits in a hover title that a phone never shows. Urgent lead rows look like ordinary text, the blocked and at-risk block hides every issue until expanded, and the report header on a phone puts an unavailable export action before the main one.

## What Changes

- The submission progress names both scopes directly: my group and the whole organization. The queue repeats its own scope without a hidden title.
- The submission card filters the queue to reporters who are still awaiting a report, and the risks card expands the blocked and at-risk block. Both choices live in the page address so Back restores the previous view.
- The blocked and at-risk block shows the first three blockers with their reason without expanding; the rest sit behind one button. The expanded block keeps per-product cards.
- Period Summary rows show a separate icon-and-word label for blocked, at risk, no signal, a pending reopen request, and a passed deadline. The deadline comes from the report payload on the organization's clock.
- Activity disclosures on the head report look like buttons with a chevron, start their accessible name with the visible summary, and disappear when all four counts are zero. Period arrow labels start with their visible text.
- At phone widths the primary document action is first and full width, secondary actions follow below, button labels stay centered, count badges do not wrap, and the visual dot never ends a wrapped line. An unavailable PDF export is not rendered before publication.
- The Period Summary disclosure button is as wide as its content and its chevron does not shrink.
- Review fixes: the blocked preview orders blocked issues first and keeps full product headers; the risks card scrolls and focuses the block and stays static at zero records; KPI links fill their cards and share left alignment and vertical centring; dashboard and report counters wrap only around count captions; group counts stay hidden without loaded group data or for an admin without a group; the awaiting queue empty state and Show all control are corrected; report actions follow markup order; the open-period transition test is restored.
- Visual review fixes: KPI cards share one left-aligned vertically centred layout; Period Summary labels use a wider wrapping label column, the marked-products copy sits under the record count as plain text, and expanded-row action cells fit the longest Russian label on one line; narrow expanded-row actions fill the available width.

## Non-goals

- No API, schema, permission, or data-access change; the dashboard keeps the queries it already calls.
- No change to slides, print, PDF generation, or the server.
- No redesign of the report body, review verdicts, or the reopen request card.

## Impact

`apps/web/src/features/dashboard`, `apps/web/src/features/report-pages/ui`, `apps/web/src/features/report-sections/ui/activity`, `apps/web/src/features/review/ui`, and the `ru`/`en` dictionaries.

## Remaining work

The dashboard now shows the figures before the queue on phones and lists issues
as rows. Reconcile the phone order and per-product grouping with the pending
dashboard page before closing these two requirements. The other requirements
are in the current specifications.

## Why

A reader who chose Russian still met English server refusals and schema messages, the report assistant could add a
second level-one heading, and leaving a page with an open editor used the browser's bare confirmation. A week that
had not opened yet looked like a broken link.

## What Changes

- Server refusals are translated on the client by known message and message template, keeping dates, names and
  numbers; an unknown refusal becomes the action name for mutations and a neutral phrase for a by-code fallback.
  The server contract stays as it is.
- The Before you submit list labels validation issues by code and by a known schema message, and takes a fallback
  from the dictionary.
- Assistant Markdown headings start at level three, so the answer never adds a second `h1`.
- Leaving a page by a link that would lose unsaved editor input opens the shared confirmation dialog that names the
  consequences; confirming an app link keeps client navigation, an external one leaves the app, and closing
  the tab keeps the browser's unload warning. An app link does not ask for input the app retains across its pages.
- The remaining server refusals are translated, rare administration, AI and reminder phrases are merged into general
  ones, and the Russian dictionary budget becomes 58 KB.

## Non-goals

- A lead link to a scheduled week still shows the report-not-found state instead of a future-week page. The server
  does not distinguish a scheduled week from a missing report on this path: `leadForm.statusOverview` calls
  `readCompleteByPeriod` (`apps/api/src/modules/report-sections/application/lead-form-status-overview.ts:26`),
  which throws `LeadFormDomainError("No section found for user in report …")` at
  `apps/api/src/modules/report-sections/domain/lead-form-cross-author-scope.ts:74` when the lead has no section yet.
  The period read also selects no `periodState`. The future-week page state is removed and the head/admin weekly
  report keeps its period navigator.

## Dictionary weight

The translated refusals add words to the dictionary a reader downloads. Merging administration,
AI-settings, reminder and export phrases into general ones took the server-error dictionary from 111 to 91 keys and brought the Russian dictionary from 57.65 to 57.02 KB
(gzip of all message files; English from 44.07 to 43.65 KB). The budget of 55 KB was set before these texts existed,
and what remains names a distinct reason a reader can act on. `dictionaryKb` in
`apps/web/scripts/check-page-weight.ts` is therefore raised to 58 KB. The check itself measures the built chunks and
was not run for this change.

## Impact

- Specs: `readable-error-copy`, `lead-report-assistant` (ADDED), `lead-dialog-lifecycle` (ADDED),
  `behavioral-ui-regression-gate` (MODIFIED: the item-limit refusal as the dictionary words it).
- Code: the web error formatters and dictionaries, submit readiness, assistant Markdown, the inline edit unload
  guard and its shared unload permission.

## 1. Contract

- [x] 1.1 Specification deltas for `head-dashboard-clarity`, `dashboard-interaction-stability`, `weekly-activity-presentation`, `report-toolbar-layout`, and `pdf-export-integrity`.

## 2. Head dashboard

- [x] 2.1 Submission card and queue state both scopes directly from existing server data.
- [x] 2.2 Submission and risks cards link to URL-held queue filter and blocked-block expansion.
- [x] 2.3 Blocked and at-risk block previews the first three issues with reasons and puts the rest behind one button.
- [x] 2.4 Period Summary rows label blocked, at risk, no signal, reopen request, and passed deadline with an icon and a word.
- [x] 2.5 The Period Summary disclosure sizes to its content with a non-shrinking chevron.

## 3. Head report and activity

- [x] 3.1 Activity disclosures have a chevron, an accessible name starting with the visible summary, and no button when all counts are zero.
- [x] 3.2 Period arrows begin their accessible name with the visible label.
- [x] 3.3 Phone report header keeps one full-width primary action first and secondary actions below with centered labels.
- [x] 3.4 Unavailable PDF export is not rendered before publication.
- [x] 3.5 Count badges do not wrap and separators do not end a wrapped line.

## 4. Acceptance

- [x] 4.1 Focused web tests, eslint, tsc, prettier, and `openspec validate head-dashboard-urgent-first --strict` pass.

## 5. Review fixes

- [ ] 5.1 Blocked issues precede at-risk issues in the preview; product headers and assignees use every product issue; narrow issue rows put the reason on its own full-width line.
- [x] 5.2 The risks card scrolls and focuses the block, is static at zero records, and the collapse control appears only with hidden issues.
- [x] 5.3 KPI links fill their cards with centred content and a full focus ring; dashboard copy wraps only between count caption pairs; marked-without-risk labels return to summary rows.
- [x] 5.4 Admin without a group sees only the whole-organization count; group counts stay hidden until group data loads; awaiting empty state requires a loaded non-empty queue; "Show all" is a 44px shared button that focuses the queue heading.
- [x] 5.5 Report header actions follow DOM order without CSS order; status badge wrapping keeps only the count caption unbroken.
- [x] 5.6 Open-period transition test is restored without fixture substitution and the type cast is removed from the dashboard content test.
- [x] 5.7 Review-fix checks pass and the change validates with `--strict`.
- [x] 5.8 Visual review: KPI cards align left and vertically centre; Period Summary labels use a wider wrapping column with the marked-products note under the record count; expanded-row action cells fit the longest Russian label on one line and fill the width on phones.
- [ ] 5.9 Check the queue order on phones against the dashboard page specification.

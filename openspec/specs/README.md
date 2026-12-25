# WeeklyReport capability map

This index maps every durable capability to one canonical home. Product capabilities are organized by the primary user outcome and lifecycle stage; role tags name every role that experiences the behavior. Mixed capabilities stay in Product when the user outcome is primary. Architecture, security, operations, data integrity, testing, and repository rules live under Engineering governance.

## Shared product capabilities

### Configure

- [landing-page-hero](./landing-page-hero/spec.md) — The public landing hero presents the Weekly Report brand and rotates curated taglines without layout shift or decorative motion. `[roles: Shared]`
- [saml-provisioning](./saml-provisioning/spec.md) — First SAML login creates a least-privilege viewer while later logins never overwrite locally governed identity or access fields. `[roles: Shared, Admin]`
- [sign-in-return](./sign-in-return/spec.md) — The sign-in page states that the session ended and returns the person to the requested page through a strictly validated in-app path. `[roles: Shared]`
- [ui-role-route-access](./ui-role-route-access/spec.md) — Role denials use one in-page wall and return each visitor to the correct role home without redundant nested gates. `[roles: Lead, Head, Viewer, Admin]`
- [user-name-display](./user-name-display/spec.md) — Each surface uses its canonical full or short user-name form, including cross-author owner labels. `[roles: Lead, Head, Viewer, Admin]`
- [route-error-recovery](./route-error-recovery/spec.md) — Route and global error boundaries expose consistent recovery without promising unverified data preservation. `[roles: Lead, Head, Viewer, Admin]`
- [readable-error-copy](./readable-error-copy/spec.md) — Known server refusals are translated while keeping dates, names and numbers, and submit readiness labels validation issues by code and known schema message. `[roles: Lead, Head, Viewer, Admin]`
- [route-query-normalization](./route-query-normalization/spec.md) — Optional route query values remain scalar and predictable for deep links and repeated-parameter fallbacks. `[roles: Lead, Head, Viewer, Admin]`
- [reporter-role-naming](./reporter-role-naming/spec.md) — The report author role reads Reporter everywhere users see it, while stored identifiers stay `lead`, and its pages live under `/reporter`. `[roles: Lead, Admin]`
- [interface-language](./interface-language/spec.md) — Russian is the primary interface language and English the second, chosen by an explicit cookie, with library formatting and user text kept verbatim. `[roles: Lead, Head, Viewer, Admin]`

### Prepare

- [archive-history-ia](./archive-history-ia/spec.md) — Navigation distinguishes current-report history from the archive of past closed reports. `[roles: Lead, Head, Viewer, Admin]`
- [report-routing](./report-routing/spec.md) — Report URLs carry stable path-segment identifiers so bookmarks and history resolve the intended report. `[roles: Lead, Head, Viewer, Admin]`
- [stage-label-canonicalization](./stage-label-canonicalization/spec.md) — Stored stage identifiers and displayed record labels stay aligned to the canonical stage vocabulary. `[roles: Lead, Head, Viewer, Admin]`
- [status-presentation-model](./status-presentation-model/spec.md) — One model owns canonical status vocabulary, tones, icons, dots, badges, and empty states. `[roles: Lead, Head, Viewer, Admin]`
- [ui-control-density](./ui-control-density/spec.md) — Grouped controls share a target height, compact actions keep a 44 px touch floor, and pipeline arrows align without bypassing visual review. `[roles: Lead, Head, Admin]`
- [ui-foundation-tokens](./ui-foundation-tokens/spec.md) — Focus, control boundaries, motion, corners and stacking come from one set of tokens on every screen. `[roles: Lead, Head, Viewer, Admin]`

### Draft

- [authenticated-product-feedback](./authenticated-product-feedback/spec.md) — Authenticated users capture contextual or page-level feedback while server-owned identity, role scope, diagnostics, inbox actions, and annotation deep links stay protected. `[roles: Lead, Head, Viewer, Admin]`
- [feedback-capture-and-lifecycle](./feedback-capture-and-lifecycle/spec.md) — Defines bounded role-scoped feedback capture, inbox triage, explicit lifecycle actions, safe dismissal, durable admin deletion and focus handling after removal. `[roles: Lead, Head, Viewer, Admin]`
- [agentation-integration](./agentation-integration/spec.md) — Defines how the Agentation toolbar, submission confirmation, event stream and thread ordering behave over the PostgreSQL-backed feedback adapter. `[roles: Lead, Head, Viewer, Admin]`
- [dialog-listbox-a11y](./dialog-listbox-a11y/spec.md) — Dialogs, period listboxes, popups, and expanders share correct focus, close, and ARIA behavior. `[roles: Lead, Head, Viewer, Admin]`
- [shared-confirm-delete-dialog](./shared-confirm-delete-dialog/spec.md) — The shared confirm-delete dialog confirms once while pending, keeps focus inside the panel, describes its consequence and ignores a disconnected trigger. `[roles: Lead, Head, Admin]`
- [list-empty-state-fidelity](./list-empty-state-fidelity/spec.md) — Filtered-list counts and empty states derive from the same rows the user can see. `[roles: Lead, Head, Viewer, Admin]`
- [first-launch-guidance](./first-launch-guidance/spec.md) — Empty lists carry the button that creates the first record or name the role whose action fills them, a finished launch step is stated rather than offered again, and repeated controls share wording. `[roles: Lead, Head, Admin]`
- [calm-interface-feedback](./calm-interface-feedback/spec.md) — Interface feedback keeps its real urgency: calm notes use the status role, icon controls use the shared hint, known refusals appear at their field, and slide rows do not repeat text in a hover tooltip. `[roles: Lead, Head, Viewer, Admin]`
- [report-badge-resolution](./report-badge-resolution/spec.md) — Risk and decision badges resolve product names report-wide instead of falling back to Unknown. `[roles: Lead, Head, Viewer, Admin]`
- [dashboard-record-count](./dashboard-record-count/spec.md) — Review-dashboard totals count each persisted product item, risk, and decision exactly once. `[roles: Head, Admin]`
- [weekly-progress-denominator](./weekly-progress-denominator/spec.md) — Head and Admin see one weekly submission-progress figure computed over the period's expected active leads. `[roles: Head, Admin]`
- [report-toolbar-layout](./report-toolbar-layout/spec.md) — Header actions and context controls remain stable, grouped and accessible across roles, view modes and period states; width-adaptive composition and sticky offsets live in report-toolbar-responsive. `[roles: Lead, Head, Viewer, Admin]`
- [report-toolbar-responsive](./report-toolbar-responsive/spec.md) — Toolbars stay usable at every supported width: clusters hold, controls stay reachable, period controls stack on narrow toolbars and sticky surfaces publish the scroll offset. `[roles: Lead, Head, Viewer, Admin]`
- [compact-overflow-containment](./compact-overflow-containment/spec.md) — Dense report content stays usable without horizontal overflow. `[roles: Lead, Head, Viewer, Admin]`
- [desktop-surface-composition](./desktop-surface-composition/spec.md) — Desktop report surfaces preserve their intended composition and hierarchy. `[roles: Lead, Head, Viewer, Admin]`
- [loading-layout-stability](./loading-layout-stability/spec.md) — Loading states reserve the layout needed by the eventual report surface. `[roles: Lead, Head, Viewer, Admin]`
- [main-content-focus-presentation](./main-content-focus-presentation/spec.md) — Main content focus remains visible and correctly presented. `[roles: Lead, Head, Viewer, Admin]`
- [stage-step-shared-component](./stage-step-shared-component/spec.md) — Stage steps share one consistent accessible presentation. `[roles: Lead]`

### Consume/Search

- [analytics-query-correctness](./analytics-query-correctness/spec.md) — Analytics results stay correct under lead scoping, republished periods and frozen snapshots; cache-key and invalidation correctness lives in analytics-cache-freshness. `[roles: Head, Admin]`
- [analytics-cache-freshness](./analytics-cache-freshness/spec.md) — Analytics cache keys hash nested inputs structurally and invalidation fences keep stale computations out of the cache. `[roles: Head, Admin]`
- [pdf-export-integrity](./pdf-export-integrity/spec.md) — PDF export state, generation, access and delivery integrity; render readiness, recovery, client status and the artifact download response are in the split pdf-export-* capabilities. `[roles: Lead, Head, Viewer, Admin]`
- [pdf-artifact-download](./pdf-artifact-download/spec.md) — Completed PDF downloads are authorized by the frozen job, resolve the completed generation's file, and declare a private no-store cache policy and a week-naming filename. `[roles: Lead, Head, Viewer, Admin]`
- [pdf-export-render-readiness](./pdf-export-render-readiness/spec.md) — Defines how the print template, the PDF worker and the printed layout prove a report rendered completely before it is captured and mapped onto job outcomes. `[roles: Lead, Head, Viewer, Admin]`
- [pdf-export-state-integrity](./pdf-export-state-integrity/spec.md) — Defines how terminal queue states, completion persistence and artifact publication stay consistent, immutable and fail closed for every PDF export row. `[roles: Lead, Head, Viewer, Admin]`
- [pdf-export-recovery-generations](./pdf-export-recovery-generations/spec.md) — Defines the monotonic export generation, quarantine of aged pending exports and the Head-only retry and recovery listing that depend on it. `[roles: Lead, Head, Viewer, Admin]`
- [pdf-export-client-status](./pdf-export-client-status/spec.md) — Defines how the export button recovers from status-query errors, keeps polling to a terminal result, survives a control remount and opens no blank tab. `[roles: Lead, Head, Viewer, Admin]`
- [pdf-export-locale](./pdf-export-locale/spec.md) — PDF exports render in the requester's chosen locale across job persistence, queue payload, retries and UI fallback. `[roles: Lead, Head, Viewer, Admin]`
- [pdf-export-omission-disclosure](./pdf-export-omission-disclosure/spec.md) — Printed publications disclose scoped incomplete-record omissions without private text and keep legacy snapshots unknown. `[roles: Lead, Head, Viewer, Admin]`
- [printable-report-document](./printable-report-document/spec.md) — Printouts read as standalone documents: the document title and printed pages carry the organization name and the week stamped on the organization clock, and browser printing sheds app chrome. `[roles: Lead, Head, Viewer, Admin]`
- [trends-query-window](./trends-query-window/spec.md) — Trends derives its date window from the current date and shows an explicit empty state when no results exist. `[roles: Head, Admin]`
- [trends-chart-semantics](./trends-chart-semantics/spec.md) — Trends shows history, lead submissions and comparison as accessible tables with status badges, full period dates and keyboard-scrollable regions. `[roles: Head, Admin]`
- [search-input-accessible-name](./search-input-accessible-name/spec.md) — The shared search control names itself after its scope, so assistive technology says what is searched. `[roles: Lead, Head, Viewer, Admin]`

## Lead product capabilities

### Prepare

- [carry-over-automation](./carry-over-automation/spec.md) — Unfinished prior-period work carries into the next period automatically; the race-safe execution write lives in carry-over-write-integrity. `[roles: Lead]`
- [carry-over-write-integrity](./carry-over-write-integrity/spec.md) — Concurrent carry-over executions converge on one race-safe write and replay only committed rows. `[roles: Lead]`
- [carry-over-participants](./carry-over-participants/spec.md) — Carry-over participants are selected before lineage deduplication, zero-participant runs anchor on draft targets and write-transaction invariants stay preserved. `[roles: Lead]`
- [carry-over-race-outcome](./carry-over-race-outcome/spec.md) — Automatic carry-over treats a publish race as an expected outcome without retrying. `[roles: Lead]`
- [lead-form-data-loading](./lead-form-data-loading/spec.md) — One tested hook owns lead-form queries, enablement, visibility gating, cache purges, and redirects. `[roles: Lead]`
- [reporter-fast-entry](./reporter-fast-entry/spec.md) — A Reporter lands on the current report with the first empty This week line focused and the units that need work expanded. `[roles: Lead]`
- [lead-quick-entry](./lead-quick-entry/spec.md) — Quick jump opens on every signed-in screen and lists only shortcuts active here and now, week-move keys advertise themselves without swallowing browser Back, and consecutive entry keeps focus and typed text. `[roles: Lead, Head, Viewer, Admin]`

### Draft

- [activity-reporting-unit](./activity-reporting-unit/spec.md) — Activity-parented records, links, and derived status behave consistently across lead, slide, head-report, and admin surfaces without changing product health. `[roles: Lead, Head, Admin]`
- [activity-record-editing](./activity-record-editing/spec.md) — Activity records are entered, edited, shown and submitted consistently in the UI. `[roles: Lead, Head, Admin]`
- [tracked-work-continuation](./tracked-work-continuation/spec.md) — Leads continue and develop the same tracked work across weekly report projections while results, comments and published history are preserved. `[roles: Lead]`
- [weekly-activity-presentation](./weekly-activity-presentation/spec.md) — A lead describes an Activity for a report week without changing the shared catalogue or another report's published presentation. `[roles: Lead]`
- [lead-dialog-lifecycle](./lead-dialog-lifecycle/spec.md) — Editable lead sections share one dialog lifecycle so view transitions cannot reopen or strand editors. `[roles: Lead]`
- [lead-form-cross-author-scope](./lead-form-cross-author-scope/spec.md) — The cross-author lens never reveals more than the curated Everyone scope. `[roles: Lead]`
- [lead-incomplete-record-drafts](./lead-incomplete-record-drafts/spec.md) — Incomplete risks and decisions are captured durably while publication, review and recovery stay complete-only and truthful. `[roles: Lead]`
- [lead-retained-incomplete-records](./lead-retained-incomplete-records/spec.md) — Entitled authors recover retained incomplete records without changing published history or bypassing access rules. `[roles: Lead]`
- [lead-form-draft-merges](./lead-form-draft-merges/spec.md) — Draft merges preserve record identity, quick-add behavior, and blocker routing behind one tested boundary. `[roles: Lead]`
- [lead-form-draft-orchestration](./lead-form-draft-orchestration/spec.md) — Draft state and optimistic-lock versions stay current, with stale conflicts refetched and explained. `[roles: Lead]`
- [lead-form-overview-activation](./lead-form-overview-activation/spec.md) — Defines how Overview acknowledgements, asynchronous writes and lineage responses stay bound to the section activation and report that issued them. `[roles: Lead]`
- [lead-form-loaded-view-model](./lead-form-loaded-view-model/spec.md) — One view model derives cross-author visibility, activity alarms, and loaded lead-form affordances. `[roles: Lead]`
- [lead-form-write-actions](./lead-form-write-actions/spec.md) — Lead writes share one action boundary while preserving conflicts, optimistic locking, and user-visible side effects. `[roles: Lead]`
- [lead-item-card-uniformity](./lead-item-card-uniformity/spec.md) — Lead item cards keep uniform height and expose truncated content through a full-text tooltip. `[roles: Lead]`
- [lead-plan-verdict](./lead-plan-verdict/spec.md) — Each prior-week planned item gets a one-action verdict recorded on the selected week without editing the prior week, with confirm-all and a review counter. `[roles: Lead]`
- [lead-pipeline-card](./lead-pipeline-card/spec.md) — Product health remains risk-derived and distinct from the lead's own stage completeness; Mine-scope lives in lead-pipeline-mine-scope. `[roles: Lead]`
- [lead-pipeline-mine-scope](./lead-pipeline-mine-scope/spec.md) — Defines which stages the lead pipeline shows in Mine mode, how the completeness counter labels them and which unassigned stages it excludes. `[roles: Lead]`
- [lead-report-controls-integrity](./lead-report-controls-integrity/spec.md) — Lead report controls avoid no-ops, accidental dialogs, clipped popovers, stale busy states, and mismatched summary populations. `[roles: Lead]`
- [lead-week-page](./lead-week-page/spec.md) — The lead week page opens on the input: the week named with one state line, thin step tabs, two-week cards with quiet records, and a phone action bar that never covers input or focus. `[roles: Lead]`
- [returned-section-notice](./returned-section-notice/spec.md) — A returned section is visible the moment it exists: the lead's navigation marks it, the report page states the return reason without expanding, and offline review and reopen decisions explain waiting for the connection. `[roles: Lead, Head, Admin]`
- [unified-report-authoring](./unified-report-authoring/spec.md) — Lead report authoring keeps inline editing, lineage, recovery, and progress semantics coherent across sections. `[roles: Lead]`
- [lead-report-health-pulse](./lead-report-health-pulse/spec.md) — A read-only, problem-first pulse opens contextual unit health without interrupting report authoring. `[roles: Lead]`
- [lead-status-overview](./lead-status-overview/spec.md) — Lead Overview groups reporting units clearly and keeps the reading grid and canonical health vocabulary coherent; the header line and first screen live in lead-report-header-and-first-screen. `[roles: Lead]`
- [lead-report-header-and-first-screen](./lead-report-header-and-first-screen/spec.md) — The lead report header states lifecycle, deadline and time left once, and the first screen stays lean: collapsed legend, first record visible, equal-height step cards. `[roles: Lead]`
- [lead-weekly-guided-flow](./lead-weekly-guided-flow/spec.md) — The editable Lead Overview guides reviewing last week, writing and a read-only Head preview in three steps with multi-line paste and persistent Undo; the Step 1 batch carry list lives in guided-batch-carry-over. `[roles: Lead]`
- [guided-batch-carry-over](./guided-batch-carry-over/spec.md) — The guided review step carries eligible unfinished work forward selectively: one row per item, verdict-aware selection, no duplicates. `[roles: Lead]`
- [lead-overview-timeline](./lead-overview-timeline/spec.md) — The temporal columns of the Lead Overview read authoritative period sources, state their emptiness plainly and match their source counts. `[roles: Lead]`
- [lead-contextual-quick-entry](./lead-contextual-quick-entry/spec.md) — A detailed form opened from quick entry keeps its entry week, and narrow risk and decision capture stays usable on a phone. `[roles: Lead]`
- [lead-overview-responsive-shell](./lead-overview-responsive-shell/spec.md) — The Lead Overview shows submission blockers, keeps Submit reachable on a phone and names every status a confirmation would promote. `[roles: Lead]`
- [lead-status-overview-actions](./lead-status-overview-actions/spec.md) — Lead Overview edits and creates Current and Next items through one canonical editor, composer and progress-interaction path. `[roles: Lead]`
- [lead-overview-week-moves](./lead-overview-week-moves/spec.md) — Lead Overview moves an item between Current and Next in place by drag, hover icons, keyboard or touch, with Undo and server-state convergence. `[roles: Lead]`
- [lead-product-accordion-identity](./lead-product-accordion-identity/spec.md) — Repeated lead-scope product accordions keep stable, instance-local accessible identity. `[roles: Lead]`
- [lead-surface-name-resolution](./lead-surface-name-resolution/spec.md) — Lead cards resolve every report-known product name without placeholder fallback. `[roles: Lead]`
- [record-dialog-layout](./record-dialog-layout/spec.md) — Item, risk, and decision editors share one consistent two-column layout. `[roles: Lead]`
- [record-status-derivation](./record-status-derivation/spec.md) — Item alarms derive from covering risks while blocker creation, escalation counts and week-placement moves stay coherent. `[roles: Lead, Head]`
- [item-progress-lifecycle](./item-progress-lifecycle/spec.md) — One stored item progress vocabulary governs pause reasons and inline Overview status resolution across week placements. `[roles: Lead, Head]`
- [risk-stage-integrity](./risk-stage-integrity/spec.md) — Product-parented risks and report records carry concrete stages; activity-parented records carry none. `[roles: Lead, Head]`
- [status-risk-unification](./status-risk-unification/spec.md) — Risk rows are the source of at-risk and blocked stage state, completeness floors, item alarms, and product escalation. `[roles: Lead, Head]`
- [risk-entry-stage-rules](./risk-entry-stage-rules/spec.md) — Covering risks force stage-chip severity floors and the risk-entry dialog does not default its stage multi-select to all stages. `[roles: Lead, Head]`

### Submit

- [lead-completion-guidance](./lead-completion-guidance/spec.md) — A compact end-of-form summary explains whether submission is possible, what to fix, and which unset statuses will become On Track. `[roles: Lead]`
- [report-section-write-gates](./report-section-write-gates/spec.md) — Save, submit, and revoke writers decide editability from canonical period and archive state and reject concurrent closure. `[roles: Lead]`
- [incomplete-record-write-gates](./incomplete-record-write-gates/spec.md) — Draft saves gate on canonical period status, incomplete replacement deletion requires explicit intent and published decisions retain complete content. `[roles: Lead]`

### Consume/Search

- [lead-report-assistant](./lead-report-assistant/spec.md) — Leads ask bounded questions over authorized report evidence through a grounded, fail-closed assistant. `[roles: Lead]`
- [lead-history-summary](./lead-history-summary/spec.md) — Lead history is period-ordered, aggregates only completed periods, and never fabricates a missing submission for compiled reports. `[roles: Lead]`
- [lead-history-numbers](./lead-history-numbers/spec.md) — History counts, card colors, dates and the week comparison match the week they describe, and the streak follows calendar weeks. `[roles: Lead, Head, Viewer]`
- [report-week-states](./report-week-states/spec.md) — A lead link to a scheduled, not-yet-open week keeps the report-not-found state instead of looking like a broken link. `[roles: Lead]`
- [lead-slide-by-product-grid](./lead-slide-by-product-grid/spec.md) — One auto-height by-product slide article renders lead, head, and viewer content with product cards, the shared subsection grid and item rows in stage order. `[roles: Lead, Head, Viewer]`
- [lead-slide-header-and-legend](./lead-slide-header-and-legend/spec.md) — Defines the slide article header summary, the priority strip, counter labels, the contributor legend and the summaries that cover every visible own record. `[roles: Lead, Head, Viewer]`
- [lead-slide-row-density](./lead-slide-row-density/spec.md) — Defines how slide rows paginate under presentation density, reflect the selected author scope, disclose clamped text in full and keep metadata outside the prose flow. `[roles: Lead, Head, Viewer]`
- [by-lead-referenced-content](./by-lead-referenced-content/spec.md) — Read-only by-lead reports preserve referenced-product contributions without changing ownership or mixing authors. `[roles: Lead, Head, Viewer]`
- [slide-inline-record-editing](./slide-inline-record-editing/spec.md) — Leads edit or delete their own slide rows through the existing form write path while read-only rows ignore activation. `[roles: Lead]`
- [status-slide-rendering](./status-slide-rendering/spec.md) — Lead slides preserve fullscreen exit, Mine/Everyone scope, row-state language, and selected-index safety. `[roles: Lead, Head, Viewer]`

### Archive/Reopen

- [reopen-requests](./reopen-requests/spec.md) — A lead can file one scoped request for a head or admin to decide race-safely from the dashboard. `[roles: Lead, Head, Admin]`
- [reopen-request-history](./reopen-request-history/spec.md) — Reopen-request history, search, paging and authorship stay complete. `[roles: Lead, Head, Admin]`
- [period-reopen](./period-reopen/spec.md) — A committed period reopen stays successful when analytics cache invalidation or its logging fails afterwards. `[roles: Head, Admin]`

## Head, Viewer and Admin product capabilities

Listed in [product-roles.md](product-roles.md).

## Engineering governance

Listed in [engineering-governance.md](engineering-governance.md).

## Verification

Run this deterministic check from the repository root. It reports duplicate or unindexed capability directories and every broken relative Markdown link; no output means the index is complete and linkable.

```bash
index="openspec/specs/README.md openspec/specs/engineering-governance.md openspec/specs/product-roles.md"
inventory=$(mktemp)
indexed=$(mktemp)
find openspec/specs -mindepth 2 -maxdepth 2 -name spec.md -exec dirname {} \; | xargs -n1 basename | sort > "$inventory"
sed -nE 's#.*\(\./([^/]+)/spec\.md\).*#\1#p' $index | sort > "$indexed"
uniq -d "$indexed" | sed 's/^/duplicate: /'
comm -23 "$inventory" "$indexed" | sed 's/^/unindexed: /'
sed -nE 's#.*\]\(([^)]+)\).*#\1#p' $index | while IFS= read -r link; do test -f "openspec/specs/$link" || echo "broken: $link"; done
rm -f "$inventory" "$indexed"
```

# WeeklyReport capability map: Head, Viewer and Admin

The other product capabilities are listed in [README.md](README.md).

## Product capabilities

### Head

#### Review

- [head-dashboard-clarity](./head-dashboard-clarity/spec.md) — The dashboard emphasizes triage through KPI cards, scope labeling and deduplicated product-grouped risks; the per-lead review queue lives in dashboard-review-queue. `[roles: Head, Admin]`
- [dashboard-review-queue](./dashboard-review-queue/spec.md) — One canonical Period Summary review queue per lead: compact rows with own-section status, signal labels and valid actions, readable from phone to desktop. `[roles: Head, Admin]`
- [head-report-visibility](./head-report-visibility/spec.md) — Heads see live drafts before submission while submission continues to gate publish and rollback; overview disclosure lives in report-overview-disclosure. `[roles: Head, Admin]`
- [report-overview-disclosure](./report-overview-disclosure/spec.md) — Overview surfaces disclose delivered content: the no-content empty state, every delivered product, what drafts add, and what count lines include. `[roles: Head, Viewer, Admin]`
- [report-card-clarity](./report-card-clarity/spec.md) — Product cards remain scannable, scope-correct, aligned, owner-attributed, and free of duplicated attention signals; the overview band lives in report-overview-navigation. `[roles: Lead, Head, Viewer]`
- [report-overview-navigation](./report-overview-navigation/spec.md) — The report overview band groups by the active scope and every activation opens and scrolls to its destination afresh, scoped to product accordions and rank order. `[roles: Lead, Head, Viewer]`
- [head-report-page](./head-report-page/spec.md) — One readable head report page: every product listed once with its substance line, directions following by what they have to say, the week and its actions named in the header, one card per lead, and the observer reading without the head's actions. `[roles: Head, Viewer]`
- [report-says-what-happened](./report-says-what-happened/spec.md) — The report list itself answers what happened this week: collapsed product rows state their essence, severity order folds quiet content, and the header states readiness and publication in one phrase. `[roles: Head, Viewer]`
- [review-verdict-integrity](./review-verdict-integrity/spec.md) — Every verdict records the reviewed section version and rejects concurrent resubmission races. `[roles: Head, Admin]`

#### Publish

- [period-lifecycle-ui](./period-lifecycle-ui/spec.md) — Only heads and admins receive confirmed publish and reopen controls backed by canonical period status. `[roles: Head, Admin]`
- [review-acknowledge-placement](./review-acknowledge-placement/spec.md) — Review acknowledgement sits inside publish-and-lock as supporting context rather than a separate gate. `[roles: Head, Admin]`

#### Consume/Search

- [head-slide-density](./head-slide-density/spec.md) — Head deck chrome adds carousel navigation, fullscreen exit, and single status presentation around the shared slide article. `[roles: Head, Admin, Viewer]`
- [head-surface-parity](./head-surface-parity/spec.md) — Head slides, dashboard, and report toolbar remove redundant chrome while sharing the report control vocabulary. `[roles: Head, Admin]`
- [dashboard-interaction-stability](./dashboard-interaction-stability/spec.md) — Dashboard interactions keep their controls stable and actionable. `[roles: Head, Admin]`

### Viewer

#### Consume/Search

- [viewer-report-navigation](./viewer-report-navigation/spec.md) — Viewer Status resolves to the current allowed report, defaults live content to submitted sections, and exposes an explicit Show all control. `[roles: Viewer]`
- [viewer-published-search](./viewer-published-search/spec.md) — Viewer Search returns only published content the viewer can open and routes results inside the viewer surface. `[roles: Viewer]`

Authority model:

- `viewer-report-navigation` defines Status authority and the live submission-state boundary: submitted by default, Show all only for the current period.
- `viewer-published-search` keeps Search authority published-only.
- The durable specifications above are the complete authority contract; this index does not duplicate their requirements.

### Admin

#### Configure

- [ai-prompt-management](./ai-prompt-management/spec.md) — Admin-managed feature prompt revisions remain typed, immutable, versioned, and fail closed at runtime. `[roles: Admin]`
- [ai-provider-configuration](./ai-provider-configuration/spec.md) — One organization-wide AI provider follows an administrator-only draft, test, activation, disable, and restore lifecycle. `[roles: Admin]`
- [ai-provider-test-queue](./ai-provider-test-queue/spec.md) — Provider test requests survive queue failures: the handoff is recoverable, the audit records an enqueue only when it happened and retries never cross suite versions. `[roles: Admin]`
- [ai-provider-admin-layout](./ai-provider-admin-layout/spec.md) — The top-level Admin AI surface keeps provider configuration compact, accessible, aligned, responsive, and free of horizontal overflow. `[roles: Admin]`
- [admin-dialog-focus-management](./admin-dialog-focus-management/spec.md) — Admin CRUD dialogs move focus inside on open and restore it to the initiating control on close. `[roles: Admin]`
- [admin-console-clarity](./admin-console-clarity/spec.md) — Admin screens stay readable for decisions: raw codes, identifiers and server errors stay in details, moments use the organization clock, and one failure block with retry and unsaved-edit protection replaces silent loss. `[roles: Admin]`
- [admin-list-usability](./admin-list-usability/spec.md) — Admin lists stay readable and predictable: tab headers separate identity from filters, one shared row-actions control reserves red for permanent deletion, filters live in the page URL, and counts read in calm, deadline-aware tones. `[roles: Admin]`
- [admin-reminders-ui](./admin-reminders-ui/spec.md) — Admins configure reminder policies through plain-language cards, inline editing, presets, and explicit permanent removal. `[roles: Admin]`
- [admin-settings-ui](./admin-settings-ui/spec.md) — Admin Settings provides honest live policy controls with validated period, policy and timezone inputs; resilient unsaved form state lives in settings-unsaved-changes. `[roles: Admin]`
- [settings-unsaved-changes](./settings-unsaved-changes/spec.md) — Settings forms preserve unsaved edits through reseeds and concurrent drafts, gate Save on a real change, and ask before leaving a changed section. `[roles: Admin]`
- [admin-navigation-responsive](./admin-navigation-responsive/spec.md) — Defines Admin tab and primary navigation, Settings secondary navigation and the responsive access to operational alerts and records on every supported viewport. `[roles: Admin]`
- [admin-snapshot-restore](./admin-snapshot-restore/spec.md) — Admin snapshot restore recovers selected admin entities, reminder delivery state, and immutable published report documents while preserving reporting-group head assignments. `[roles: Admin]`
- [admin-snapshot-reminder-restore](./admin-snapshot-reminder-restore/spec.md) — Snapshot restore keeps reminder rules, policies and delivery state. `[roles: Admin]`
- [admin-stage-assignment](./admin-stage-assignment/spec.md) — Stage-to-lead assignment saves atomically against the composite uniqueness rule. `[roles: Admin]`
- [slide-capacity-signals](./slide-capacity-signals/spec.md) — Product assignment warns an admin when a lead's ownership load becomes presentation-heavy. `[roles: Admin]`
- [admin-user-group-form](./admin-user-group-form/spec.md) — Admin user forms preserve explicit group absence while keeping role-specific validation and payloads consistent. `[roles: Admin]`
- [structured-user-name](./structured-user-name/spec.md) — Admin-managed surname, given name, patronymic, display name, short form, and initials derive consistently. `[roles: Admin, Shared]`
- [user-position](./user-position/spec.md) — Admins maintain a user's job title in the contract, table, and edit form. `[roles: Admin]`

#### Prepare

- [reliable-reminder-delivery](./reliable-reminder-delivery/spec.md) — Reminder retries use atomic claims and surface uncertain SMTP delivery explicitly under worker and database failures. `[roles: Admin, Lead, Head]`
- [reminder-schedule-integrity](./reminder-schedule-integrity/spec.md) — Reminder rules and derived schedules stay consistent with policies and periods. `[roles: Admin, Lead, Head]`
- [reminder-delivery-recovery](./reminder-delivery-recovery/spec.md) — Failed and stale reminder executions are recorded and recovered without duplicates. `[roles: Admin, Lead, Head]`

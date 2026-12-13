# WeeklyReport

Weekly status reports for a software department: leads fill structured
report sections, the head reviews/publishes/exports a unified report. This
glossary fixes terms that have been ambiguous or overloaded in the codebase.

**Product north star:** make entry fast, simple, and intuitive. The leads' weekly
entry is the product's core job; every design choice serves making it effortless,
and stakeholder feedback returns to this constantly. When a design decision is in
doubt, the option that makes entry quicker and clearer wins.

## Reporting periods & submission

**Reporting period**:
The weekly window a report covers — the `Report` row itself. Its canonical
`periodState` is one of `scheduled`, `open`, `published`, or `archived`.
The companion lifecycle tuple (`status`, `periodStatus`, `archived`, audit
flags, and applicable timestamps) is stored on the same row and updated with
it: `periodStatus` carries the `reopened` flavour while `periodState` returns
to `open` for an editable reopened period. A period is never "submitted";
submission is a per-lead act on a section within the period (see _Lead
submission_).
_Avoid_: week (the period is the window, not the calendar week label).

**Period policy** (Settings → Periods sub-tab):
The organization-wide DEFAULTS and automation rules for how reporting periods
behave, stored on the `AppSettings` singleton. Two kinds: cadence/deadline
defaults (period length, working days, default deadline days, grace hours,
deadline time) and automation switches that real consumers read — the
period-creator / auto-publisher / auto-archiver schedulers and the request-path
late-submission and reopen guards (`autoCreatePeriods`,
`autoPublishAfterDeadline`, `autoArchiveWeeksAfterPublish`,
`allowLateSubmissions`, `allowReopenAfterPublish` + `reopenWindowHours`). It does
NOT create individual periods — that is _Period management_. Policy is the org
rule; management is the instance.
_Avoid_: period settings used loosely (say "period policy" for the org rules,
"period management" for the per-instance tab).

**Period management** (Admin → Periods tab):
The CRUD-and-lifecycle surface for INDIVIDUAL reporting-period instances —
manually create / edit / publish / reopen / archive / delete a specific period,
listed by lifecycle state (active vs archived). It acts on one `Report` row at a
time. Distinct from _Period policy_, which sets the org-wide defaults that
automation applies across periods; the two are complementary, not duplicates.
_Avoid_: period settings (that is the policy sub-tab, not this instance tab).

**Current period**:
The single active reporting period a role is working in now — `open` or
`reopened`, not archived. In a period navigator it is marked as current (e.g. a
check), distinct from past periods.
_Avoid_: latest period (a published-then-archived period can be the latest yet
not current).

**Lead submission** (a period is "submitted" _for a given lead_):
A period is "submitted" only from one lead's point of view: that lead has
submitted their own section for that period (`ReportSection.submittedAt` set).
It is per-lead and per-period — the same period can be submitted for one lead
and not another. It is NOT a property of the period and NOT the same as the
period being `published`. A lead's **history aggregates** (the summary rail's
traffic-light totals, average items, total risks) count only _completed_
periods — those submitted, published, or archived; a draft period is provisional
and excluded, but disclosed beside the numbers ("N draft not included"). The
history list itself is ordered by reporting-period chronology (newest period
first), independent of when the section row was created.
_Avoid_: submitted period (no such global state — always qualify "for lead X").

**Archived period**:
A reporting period that has been closed and moved out of the active set
(`archived` flag). Independent of submission: a period can be archived without
the lead ever having submitted ("просто закрыли, человек не сделал"). In a
period navigator it reads quietly (neutral marker / basket), never as a status
hue.
_Avoid_: deleted (archived data is retained), locked (that maps to
`published`).

**Status observation (the viewer's relationship to a period)**:
The viewer role observes the **Current period** live, scoped to the viewer's
granted groups (`ViewerGroupAccess`). It is read-only for report **content** — a
viewer never edits items/risks/decisions — but _Review_ and _Acknowledgement_ are
a separate, orthogonal write surface layered on top, so "read-only" qualifies the
content, not every act the viewer can take. On the live Current period the default
view shows only SUBMITTED sections; a **Submission-state visibility** toggle reveals
all sections including unsubmitted drafts (the same content the head sees). The
published snapshot is shown as-is, unfiltered. The viewer is a _status observer_,
not a consumer of finished reports: visibility is NOT gated on `published`. The resolved destination is the **Status target**: the Current period
when one exists with viewer-visible content, else the latest viewer-visible
published report (a published fallback is NOT a Current period — that term stays
reserved for the editable state). Search remains published-scoped, so a live
submitted record is readable before it is searchable.
_Avoid_: published-only viewer; consumer (a viewer watches live status, not only
completed reports).

**Reopen request (section reopen)**:
A lead-initiated ask to edit their OWN already-submitted section again — one
`ReopenRequest` row (status `pending` → `approved` / `rejected`) tied to one
`ReportSection`. The decision is a **review** act owned by the **head** (admin
inherits it): approving flips that section `submitted` → `draft` (clears
`submittedAt`, stamps `revokedAt` / `revokedBy`) so the lead can edit again;
rejecting leaves the section submitted with an optional head note. It is
**per-section**, NOT a period-level reopen — it never changes the period
lifecycle. A reopen request is only meaningful while the section is editable
after approval, i.e. the period is `open` or `reopened`; a `published` /
`archived` period is reached only through a period-level reopen first (see
_Period management_). Distinct from **Revoke**, a proactive un-submit of a section
without any lead request — performed by the head / admin directly, or by a
designated reviewer through a `changes_requested` _Verdict_ (see _Review_;
`revokeAllSubmitted` / per-section revoke).
_Avoid_: "reopen the period" (that is the period-level lifecycle reopen in
_Period management_, not this); "head un-submitted it" (that is _Revoke_, no
request involved).

## Review & acknowledgement

**Review**:
An advisory act by which a reviewer judges a lead's submitted section for a
reporting period and records the judgment — a _Verdict_ plus optional
record-anchored _Review comments_. A review NEVER changes the **period**
lifecycle (it never publishes or locks); its strongest effect is to send one
section back for rework (see _Verdict_). It is a capability several roles hold,
not a role (see _Reviewer_), and it rides the existing leadership middleware
chain + group scope, so it adds no new access role.
_Avoid_: "review the period" (a review is per-section and advisory); sign-off /
approval gate (a verdict never gates the head's publish).

**Reviewer**:
The capability to perform a _Review_ on a group — NOT a separate access _Role_.
It is carried by the **head** (over their own group, implicitly), the **admin**
(over all, implicitly), and any **viewer designated** for the group
(`ViewerGroupAccess.canReview`). Because reviewing is a capability multiple roles
hold — the head reviews too — it is deliberately never a fifth enum role: `Role`
is single-valued per user, so a `reviewer` role could not coexist with a head who
also reviews.
_Avoid_: a `reviewer` access Role; equating reviewer with viewer (every reviewer
has group access, but not every viewer is a designated reviewer).

**Acknowledgement ("Ознакомлен")**:
The lightest review signal — a group-level read-receipt by which any access-holder
(head / admin / viewer) records that they have **seen** a group's report for the
period. It carries no verdict and no comment; its only purpose is visibility into
who has looked (the head can see this). Available to a plain viewer, where _Verdict_
is not.
_Avoid_: treating acknowledgement as approval (seeing is not approving); a
per-record ack (acknowledgement is whole-group).

**Verdict**:
A designated reviewer's **per-section** judgment on a lead's submission —
`approved` (the section stays submitted; pair with comments for soft feedback) or
`changes_requested` (the section is AUTOMATICALLY un-submitted, `submitted →
draft`, and returned to the lead, who is notified in-app). The verdict is the only
review act that touches state, and only at the section level — never the period.
_Avoid_: a per-record verdict (the verdict is per-section; only _Review comments_
are per-record); a verdict that locks the period (that is the head's _Publish &
Lock_).

**Review comment**:
A reviewer's note anchored to a CONCRETE record — one Item, Risk, or Decision —
so the lead sees exactly where something is wrong. Flat, with no reply threads in
the MVP. Rendered inline at the record, carrying the reviewer's name, never
repeating the record's own text.
_Avoid_: a whole-report comment (a review comment anchors to one record);
duplicating record content into the comment.

**Submission-state visibility (the head / viewer toggle)**:
On the **live Current period**, the head and viewer default to seeing only
SUBMITTED sections; a toggle reveals all sections including unsubmitted drafts. A
per-user view filter on the submitted/all axis — analogous to the lead's _Record
visibility_ Mine/Everyone toggle, but a different axis. It applies ONLY to the live
current period; the published snapshot renders as-is.
_Avoid_: filtering the published snapshot by submission state (the toggle is
live-period only); conflating it with _Record visibility_ (that is the lead's
own-vs-everyone axis, not submitted-vs-all).

## Product feedback

**Feedback annotation**:
An authenticated user's original request anchored by Agentation to a page,
element, text selection, or area. Its author may correct it; reviewers reply
rather than rewriting another person's words.
_Avoid_: review comment (that belongs to report review); ticket (the annotation
has not entered a separate delivery workflow).

**Feedback inbox**:
The role-scoped workbench where permitted feedback is understood, discussed,
viewed with inline context, and triaged without changing report lifecycle
state. It never navigates to the originating page.
_Avoid_: Agentation sidebar (that is the capture surface); review queue (product
feedback is separate from report review).

**Feedback triage**:
The lifecycle of a feedback annotation: `new` → `acknowledged` → `resolved`, with
`dismissed` as the retained non-fix outcome. A reply explains progress or asks
for clarification; it does not change lifecycle by itself.
_Avoid_: approval (acknowledged means seen, not accepted); free-form status.

**Feedback dismissal**:
A terminal non-fix decision that preserves the annotation, author, thread, and
captured evidence together with the reason.
_Avoid_: treating dismissal as deletion; won't fix (use the canonical lifecycle
term `dismissed`).

**Feedback deletion**:
An explicit, confirmed deletion of exactly one visible feedback item from either
source, available only to an admin. Agentation keeps its session while stored
annotation events are removed explicitly and annotation/thread children
cascade; legacy ProductFeedback children cascade.
It is never offered in bulk.

## AI provider control

**AI provider revision**:
A saved candidate or retained version of the organization-wide generation and
embedding configuration. Revisions move through `draft`, `validated`,
`preparing`, `active`, `failed`, or `superseded` lifecycle states.
_Avoid_: provider card (a card is presentation, not the configured version).

**Capability test**:
The synthetic server-side check that establishes whether a revision can perform
the generation and embedding capabilities WeeklyReport requires.
_Avoid_: connection test (successful authentication alone is insufficient);
validation of every provider feature.

**Provider activation**:
The explicit administrator decision that makes one tested revision the global
configuration, after any required embedding preparation completes.
_Avoid_: save (saving creates a draft); enable (activation selects a revision,
while enablement describes whether the integration serves users).

**Provider disablement**:
Turning off AI use while retaining the active configuration and its credentials
for later recovery. A non-active draft or failed revision may instead be
discarded and cannot be restored.
_Avoid_: delete provider; deactivate draft.

## Products, stages, items & scope

Moved to [docs/context/products-and-scope.md](docs/context/products-and-scope.md).

## Identity & users

**User name (ФИО)**:
Authored as three parts — `lastName` (Фамилия, required), `firstName` (Имя,
required), `middleName` (Отчество / patronymic, optional). The single `name`
column is KEPT as a stored, denormalized display value recomputed from the parts
on write (not removed — SAML supplies only a combined `displayName` with no
parts, so a derived `name` would blank SAML users). Display forms come from the
parts: **full** «Берёзов Александр Владимирович», **short** «Берёзов А.В.»
(surname + dotted initials of the remaining parts; no patronymic → «Берёзов
А.»), and a **two-letter mark** «БА» (first letters of surname + given name, in
that order). Where each form appears is a fixed policy (see ADR 0006): the full
ФИО shows ONLY in the user's own top navigation badge; the two-letter mark is for
round avatar chips and the tightest inline marks (the item-row stage micro-chip
«Development · ВИ»); every other place a name is rendered as a spelled-out text
label — SDLC stage owners (own AND cross-author), slide owners + contributors,
the leads table, cross-author authors, dashboard escalations — uses the short
form. A foreign co-owner's short name is allowed to leave the server for the
cross-author stage label (it carries surname + initials, never the full ФИО).
_Avoid_: editing `name` directly (it is derived from the parts); first-word +
last-word initials (that yields surname + patronymic «БВ», a known bug); the full
ФИО anywhere except the user's own top badge.

**Position (должность)**:
A person's HR job title (e.g. «Тимлид», «Аналитик»). Free text, optional,
maintained only by the admin. Independent of Role: any access Role can hold any
job title. Keycloak carries its own должность attribute, but it is NOT pulled —
the admin owns this field.
_Avoid_: role (Position is the HR title; Role is the access level).

**Role**:
The access level a user has in the app — `lead` / `head` / `admin` / `viewer`.
Set ONLY by the admin; every newly registered user defaults to `viewer`. Not
carried by the IdP (Keycloak has no role attribute) and never synced from it. A
`viewer` not attached to any product sees nothing — they can only log in.
_Avoid_: position (Role is access, not the job title).

**Account (УЗ) / corporate email**:
A user's identity, keyed by their corporate email — which is also the SAML
identifier (`samlId`). SAML / Keycloak exists ONLY to authenticate and minimally
register a person on first login; it is not the source of the rich profile.
After that first registration the record is never re-synced from the IdP — the
admin owns the profile thereafter.
_Avoid_: login / username (the corporate email is the account key).

## Reminders & notifications

**Reminder**:
The admin-facing concept of a configurable nudge the org sends about a report
period — the unit an admin manages on the Reminders tab. An admin turns a
Reminder on or off and sets when it fires relative to the period deadline (e.g.
«24h before»). One Reminder card corresponds to exactly one Reminder policy.
_Avoid_: «policy» in admin-facing copy (the UI word is Reminder); conflating a
Reminder with a single sent email (one Reminder fans out to many sends).

**Reminder type**:
The meaningful what-plus-who of a Reminder, chosen as one preset: «Deadline
reminder to leads» (nudges leads who still have a draft, before the deadline) or
«Escalation digest to head» (tells the head about late leads, after the
deadline). The engine stores this as a kind × audience pair; the admin picks the
pair as one choice, never two independent dropdowns.
_Avoid_: exposing `kind` and `audience` as separate admin controls (only the
two presets above are valid pairings).

**Reminder policy**:
The durable engine template behind a Reminder — declares the type, the timing
offset from the deadline, timezone, and a validity window (when the policy is
live). The source of truth the scheduler reads. «Reminder policy» is the
internal/engine name; the admin sees it as a «Reminder».
_Avoid_: surfacing the term «policy» to admins.

**Reminder rule**:
The concrete per-period instance a Reminder policy generates for one report
period (fires once for that period). Engine-internal bookkeeping; not shown to
admins as a managed list.
_Avoid_: presenting the generated rules as a «schedule» the admin edits — they
are derived, read-only, and after the simplification collapse to a single
«next send» hint.

## Slides & UI affordances

**Tooltip / hover affordance**:
There are two distinct hover-reveal systems — do not conflate them. (1) The
shared **Radix tooltip** (the `ui/tooltip` primitive, content rendered in a
portal so it is never clipped). (2) The separate **stage-chip portal**
(`sdlc-tooltip`, a `createPortal` singleton) that escapes accordion
`overflow:hidden`; it is NOT Radix.
_Avoid_: "the tooltip" unqualified (ambiguous across three systems); calling the
`sdlc-tooltip` portal "Radix".

**Ownership capacity (soft cap)**:
`MAX_PRODUCTS_PER_LEAD` is the recommended number of active products owned by
one lead. The admin product-assignment UI shows a non-blocking advisory at or
above this count; it never blocks saving. Slide presentation capacity is a
separate auto-height concern governed by `lead-slide-by-product-grid`.
_Avoid_: limit (the recommendation does not enforce a write constraint).

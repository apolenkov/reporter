# activity-record-editing Specification

## Purpose

Define how activity-parented records are entered, edited, shown and submitted in the user interface. The data model, links and derived status live in activity-reporting-unit.

## Requirements

### Requirement: The record dialog lets the lead choose an activity or a product parent

The Item, Risk/Blocker, and Decision entry dialogs MUST let the lead pick a
project ACTIVITY, not only a product, as the record's parent. The parent picker
MUST offer the section author's products AND attached activities. When the
chosen parent is an activity, the dialog MUST hide the SDLC Stages selector and
MUST NOT apply the stage-required rule — an activity has no stage to pick. The
same parent-picker behaviour applies to items, risks, blockers, and decisions.
A blocker is a risk with severity `blocked`; item workflow stores progress only
(see [record-status-derivation](../record-status-derivation/spec.md)).

#### Scenario: choosing an activity hides the stage selector

- **GIVEN** the Add item dialog open with products and activities available
- **WHEN** the lead selects an activity as the parent
- **THEN** the SDLC Stages selector is not rendered
- **AND** the lead can save the item without selecting any stage

#### Scenario: the parent picker is shared by risks and blockers

- **WHEN** the lead opens the risk or blocker entry
- **THEN** the same parent picker is shown, offering products and activities

#### Scenario: switching from a product to an activity clears stage selection

- **GIVEN** the dialog open on a product with two owned stages, one stage checked
- **WHEN** the lead switches the parent to an activity
- **THEN** the stage selection is cleared and the stage selector is hidden
- **AND** switching back to a product re-shows the stage selector with no
  pre-selected stage

### Requirement: Activities render on the lead form, slides, and head report like products

Activities MUST render on the lead form, the lead slides, and the head report
with the same records/risks/blockers presentation a product uses, minus the SDLC
stage lane. On the lead form the split mirrors products exactly: the Project
Activities section (`activity-status-section.tsx`) is a STATUS-ONLY surface —
each attached activity renders as a card carrying its name, linked product(s),
and the risk/blocker-floored traffic-light pills, and MUST NOT list or accept
record content. The activity's records (items, risks, decisions) MUST render and
be editable in the main record sections (Current Week / Next Week / Risks /
Decisions, and the unified by-state view when enabled), grouped under an
activity lane keyed by `activityId` and labeled with the activity name — the
same grouping treatment product records get, without a stage lane. On the lead
slides, `lead/lead-slides-deck-view.tsx` renders the current section-slide and
grid model projections. Each Activity retains a named subsection, status and
linked-product labels under its single known Product home or Shared context
when it has zero, multiple or unknown Product links; Activities MUST NOT form
a separate status-grouped pill lane. On the head report
(`activity-status-strip.tsx`, `weekly-report-page.tsx`) each activity renders in
the report body like a product — its records and linked product(s) — instead of a
status-only strip. Every surface MUST show the activity's linked product(s).

#### Scenario: the lead form renders a status-only activity card

- **WHEN** a lead opens their report form for a section attached to an activity
- **THEN** the activity renders as a card showing its name, linked product(s),
  and its derived traffic-light status
- **AND** the card lists no record content and offers no record entry
- **AND** no SDLC stage pipeline is rendered for the activity

#### Scenario: activity records are edited in the main record sections

- **GIVEN** a section owning an activity-parented current-week item, a risk, and
  a decision
- **WHEN** the lead opens the report form
- **THEN** each record renders in its matching main section under a lane
  labeled with the activity's name
- **AND** the lead can edit and delete it there exactly like a product record

#### Scenario: an activity lane never collapses into a product group

- **GIVEN** an activity-parented item (`productId` empty, `activityId` set)
- **WHEN** the week sections build their grouped columns
- **THEN** the item appears under its activity's lane, not under any product
  and not silently dropped

#### Scenario: activity items occupy priority ranks

- **GIVEN** an activity-parented item holding priority rank 1
- **WHEN** the lead opens the rank picker on any other own item
- **THEN** rank 1 is presented as taken

#### Scenario: the unified by-state view includes activity records

- **GIVEN** the org's unified activity view flag is on and a section owns an
  activity-parented item
- **WHEN** the unified view renders
- **THEN** the activity-parented item appears in its state bucket alongside
  product items, and its alarm derivation stays isolated (Q1)

#### Scenario: the slides retain named activity subsections

- **WHEN** the lead slides render for a section carrying activities
- **THEN** each activity appears as a named subsection under its single known
  Product home or Shared context for zero, multiple or unknown Product links
- **AND** each subsection retains the activity's status and linked-product labels
- **AND** activities do not form a separate lane grouped by traffic-light status

#### Scenario: the head report renders each activity like a product

- **WHEN** the head opens the assembled weekly report
- **THEN** each activity renders in the report body with its records and linked
  product(s), minus the stage lane

### Requirement: A section attached only to activities can be submitted

A lead whose section is attached to activities but NO products MUST be able to
submit the section. The submit write schema (`submitSectionSchema`) MUST NOT
require at least one product status when the section carries only activities;
submit validation ranges over the union of product statuses and activity
statuses. Submit validation MUST mirror the per-product status loop for
activities: every activity attached to the section MUST carry a non-null
traffic-light status at submit — in the activity-only case AND the mixed case —
and a submitted activity with a null or absent status MUST be rejected, the
activity-level analogue of the missing-product-status rule. This tightens
`activityStatusInputSchema.status` (nullable/optional on draft) to non-null at
submit, the way `submitSectionSchema` already tightens `projectStatuses.status`.

#### Scenario: an activity-only section submits

- **GIVEN** a lead attached to one or more activities and zero products, each
  activity carrying a non-null status
- **WHEN** the lead submits the section
- **THEN** submission is accepted (the "at least one product status" rule does
  not block it)

#### Scenario: an activity with no status blocks submit

- **GIVEN** a lead attached to an activity that carries a null or absent status
- **WHEN** the lead submits the section
- **THEN** submission is rejected until that activity carries a traffic-light
  status

#### Scenario: a mixed section still requires each product's status

- **GIVEN** a lead attached to a product and an activity
- **WHEN** the lead submits without setting the product's status
- **THEN** submission is still rejected for the missing product status (the
  activity does not substitute for it)

### Requirement: General record entry accepts activity-only sections

Generic current/next item, risk and quick-add controls MUST be available to an
editable section with at least one assigned product or attached activity. A
section with neither MUST keep generic entry disabled with explanatory copy.
Read-only sections MUST retain their existing entry restrictions. The existing
product-prefilled Blocker quick-add shortcut MUST remain disabled without a
product; activity risk entry continues to support blocked severity.

#### Scenario: An activity-only lead opens record entry

- **GIVEN** an editable section with no products and an attached activity
- **WHEN** the lead uses current/next Add item, Add risk or generic quick add
- **THEN** the requested editor opens and offers the attached activity as a parent
- **AND** activity item entry does not require an SDLC stage

#### Scenario: Empty and read-only sections retain entry restrictions

- **GIVEN** a section with no available parent or a read-only section
- **WHEN** the section renders record entry controls
- **THEN** no unavailable generic entry action can be activated

#### Scenario: The product Blocker shortcut keeps its prefill contract

- **GIVEN** an editable activity-only section with generic quick add available
- **WHEN** the lead opens quick add
- **THEN** the product-prefilled Blocker shortcut remains disabled
- **AND** the Risk action remains available

### Requirement: Unified item editing preserves activity parent context

The unified activity layout MUST pass the section's available activity parent
options into the existing item editor. When an activity-backed item is edited,
the parent picker MUST select its current activity and MUST offer the other
available activity parents. The unified adapter MUST NOT replace source-parent
semantics, locking, or shared item-dialog save behavior.

#### Scenario: Lead edits an activity-backed item in the unified layout

- **GIVEN** an activity-backed item and two activities available to its section
- **WHEN** the lead opens that item from the unified activity list
- **THEN** the shared Parent picker selects the item's current activity
- **AND** it offers the other activity as an alternative

### Requirement: Unified activity copy names only available actions

Readonly unified activity empty-state and accordion copy MUST NOT instruct the
user to use Add because no Add action is available. Editable unified activity
copy MUST retain its Add guidance.

#### Scenario: Readonly unified activity is empty

- **WHEN** a readonly unified activity section has no items
- **THEN** its empty state describes the absence of activity items
- **AND** neither the empty state nor its accordion subtitle advertises Add

#### Scenario: Editable unified activity is empty

- **WHEN** an editable unified activity section has no items
- **THEN** its empty state and accordion subtitle retain the existing Add
  guidance

### Requirement: The activity status refusal notice reflects the observed alarm floor

When a pick is refused by the record-only alarm floor, the refusal notice
MUST remain tied to the alarm floor observed at pick time. An observed change
of that floor — including its removal and any later reappearance — MUST
invalidate the stored notice without requiring another pick. Only a new
refused pick MAY raise the notice again, and an unchanged floor MUST preserve
it.

#### Scenario: The covering risk is resolved after a refused pick

- **GIVEN** an activity whose pick was refused by a covering alarm floor
- **WHEN** the observed alarm floor lifts without another pick
- **THEN** the refusal notice is no longer rendered
- **AND** lowering the status is permitted again

#### Scenario: A floor reappears without a new pick

- **WHEN** the observed alarm floor returns after having lifted
- **THEN** the earlier refusal notice stays cleared
- **AND** only a new refused pick shows it again

### Requirement: Unified activity editing commits only against a live own target

A unified activity edit or delete captured in a dialog MUST re-resolve its
target against the latest entries in the same week before committing:
exactly the captured physical id, else exactly one own row sharing the
captured stable lineage in that week. When no safe target exists — the row is
missing, moved, foreign, ambiguous or still unreconciled — the commit MUST
NOT notify the parent, MUST keep the dialog state and unsaved input, and
MUST surface an explicit recovery error. An accepted save MUST write the
resolved live identity while preserving the user's edited fields.

#### Scenario: A save response reminted the physical id

- **GIVEN** an open editor for a row whose physical id changed after a save
- **WHEN** the stable lineage resolves to exactly one own row in the same week
- **THEN** the edit commits to the live identity without duplicating the row
- **AND** the editor closes

#### Scenario: The captured target no longer resolves

- **WHEN** the captured row cannot be resolved to one live own row in its
  original week
- **THEN** no parent write is emitted
- **AND** the dialog stays open with an explicit error until deliberate
  dismissal

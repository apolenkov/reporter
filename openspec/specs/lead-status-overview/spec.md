# lead-status-overview Specification

## Purpose

Keep the lead Overview readable and contained by grouping reporting units and using the canonical health vocabulary. Its temporal columns are specified in `lead-overview-timeline`; the report header line, the collapsed legend and the first-screen layout live in `lead-report-header-and-first-screen`.

## Requirements

### Requirement: Overview MUST group and identify reporting units clearly

Products and Activities MUST remain peer reporting-unit types in stable
Product-first order. The editable week MUST show one list without group headings. Other views retain explicit group boundaries and counts. The visible
label of each unit MUST retain its complete identity at the accepted desktop
viewports; a status badge or metadata MUST NOT force the only name label into a
single-line ellipsis. Grouping MUST NOT duplicate Activity rows beneath linked
Products.

#### Scenario: Long Product and Activity names are rendered

- **WHEN** a reporting-unit name exceeds the first-column single-line width
- **THEN** the complete name remains visually readable through wrapping
- **AND** status and metadata remain associated with the same unit
- **AND** the document has no horizontal overflow

#### Scenario: Both reporting-unit types are present

- **WHEN** Overview contains Products and Activities
- **THEN** the editable week shows one uninterrupted list, and other views show one labelled group per type with its real count
- **AND** every reporting unit appears exactly once in canonical order

### Requirement: Lead report MUST expose an addressable compact Overview

The `/reporter/report/:reportId` route MUST expose addressable Report and Slides views, defaulting to Report Overview. Report MUST retain canonical document/context controls and one unit-header Add item action per eligible unit. Additional contextual create controls MUST reuse the same handlers, not another persistence path. Removing Edit mode MUST preserve `unified-report-authoring` parity.

#### Scenario: A lead opens a report without a mode

- **WHEN** an authenticated lead opens `/reporter/report/:reportId`
- **THEN** Report is selected with the compact Overview projection
- **AND** Slides remains directly reachable without a modal

#### Scenario: A lead opens an explicit edit link

- **WHEN** the route contains `mode=edit`
- **THEN** the route normalizes to the canonical Report URL without writing or duplicating records
- **AND** editable controls, autosave, submit, and completion remain available according to section eligibility

#### Scenario: An editable lead opens the default route

- **WHEN** the lead opens `/reporter/report/:reportId` without a mode query
- **THEN** Report retains report identity, autosave, Fill from, Retry after autosave error, Submit, period navigation, visibility, mode controls, and the eligible unit-header Add item action
- **AND** all actions use canonical editor eligibility and handlers

#### Scenario: An Overview action opens a canonical dialog

- **WHEN** the lead activates unit Add item, contextual creation, Fill from, Submit, or reopen/revoke
- **THEN** the existing lead dialog host handles the action
- **AND** no Overview-specific mutation endpoint or draft store is used

### Requirement: Overview MUST render each reporting unit once

The Overview MUST treat Product and Project Activity as peer reporting-unit
types. Products MUST appear in their stable existing order, followed by
Activities. An Activity with zero, one, or multiple linked Products MUST appear
once; linked Products MUST be secondary labels and MUST NOT create duplicate or
nested Activity rows. Historical parents represented by authoritative report
data MUST remain visible under their stored labels.

#### Scenario: An activity links to multiple products

- **WHEN** the authorized section contains one Activity linked to two Products
- **THEN** Overview renders one Activity reporting unit with both Product labels
- **AND** the Activity is not repeated beneath either Product

#### Scenario: A historical parent is no longer assigned

- **WHEN** an authoritative temporal source contains an item whose parent is absent from the current assignment catalogue
- **THEN** Overview appends one historical reporting unit using the stored parent label
- **AND** the source item is not dropped or silently reassigned

### Requirement: Overview status MUST reuse canonical health semantics

A Product header MUST use the current risk-floored owned-stage status and stage
coverage. An Activity header MUST use its independent Activity status and
linked-Product labels. Activity health MUST NOT change the status of a linked
Product. The Overview MUST use the canonical on-track, at-risk, blocked, and
no-status vocabulary and color tokens. A Product whose stage is marked red or
yellow without a covering risk MUST show the unbacked mark as text beside its
name; the mark MUST NOT change the Product status or the health counts, and the
Report health summary MUST state the number of such Products separately. The summary MUST render a visible health
badge only for `at-risk` and `blocked`; `on-track` and `empty` MUST remain
valid model values and MUST NOT be relabelled as a different health.

#### Scenario: A linked activity is blocked

- **WHEN** an Activity is blocked and its linked Product has no Product-level blocked or at-risk floor
- **THEN** Overview shows the Activity as blocked
- **AND** the linked Product retains its independently derived status

#### Scenario: A unit has no actionable health

- **WHEN** a unit is `on-track` or `empty`
- **THEN** no unit health badge is rendered
- **AND** its name, ownership metadata, linked Products, and content remain available

#### Scenario: A stage is marked red without a risk

- **WHEN** a Product stage is stored red and no complete risk covers it
- **THEN** the Product has the on-track status and no health badge
- **AND** its header says that it is marked red without a recorded blocker

#### Scenario: A unit requires attention

- **WHEN** a unit is `at-risk` or `blocked`
- **THEN** the canonical label, tone, and dot are rendered once

### Requirement: Overview read path MUST preserve access and lifecycle invariants

The Overview tRPC read path MUST use a canonical protected procedure chain and
the same object-level author/report access rules as the lead form. It MUST bound
predecessor lookup to the immediate earlier period and one authorized section.
It MUST NOT mutate `periodState`, its companion lifecycle tuple, report content,
or published snapshots.

#### Scenario: A caller requests another lead's predecessor

- **WHEN** the session lacks access to the requested author's selected or prior section
- **THEN** the procedure returns no foreign content through rows, counts, labels, or errors

#### Scenario: Overview is loaded repeatedly

- **WHEN** the same Overview is loaded multiple times
- **THEN** report and lifecycle rows remain unchanged
- **AND** each temporal source count equals its rendered item count

### Requirement: Earlier open work MUST be collapsed by default

The register of earlier open work (paused and unscheduled work from earlier periods) MUST render as a single disclosure line stating its count and MUST show its items only when the lead expands it. Its content, once expanded, and the replan actions MUST remain as specified for tracked work.

#### Scenario: earlier open work exists

- **WHEN** four earlier open items exist
- **THEN** the Overview shows one line stating four earlier open items, collapsed
- **AND** expanding it reveals the items with their existing replan action

#### Scenario: no earlier open work exists

- **WHEN** no earlier open item exists
- **THEN** the register renders nothing

### Requirement: Overview previews MUST preserve reading and secondary-action access

Editable Current/Next previews MUST keep readable copy, a separate complete-editor action, a status interaction, and one applicable secondary-action disclosure. Read-only previews MUST expose no write action. Move MUST follow the placement-or-acknowledgement contract in `record-status-derivation`, not reinterpret Continue next week.

#### Scenario: the lead reads and edits a long update

- **WHEN** an editable long update is collapsed
- **THEN** its full-text disclosure remains operable and its copy remains readable
- **AND** copy activation opens the editor with accessible name `Edit item: <update text>`
- **AND** its status icon is named `Status of <update text>: <status>`
- **AND** Edit details opens the same editor

#### Scenario: secondary actions share one disclosure

- **WHEN** Edit details, Update status, or an applicable Move action exists
- **THEN** one disclosure named `More actions for <update text>` exposes those actions
- **AND** it is absent when no secondary action applies
- **AND** outcome actions, text disclosure, and focus restoration remain operable

#### Scenario: a Current occurrence is postponed to Next

- **WHEN** the lead selects Move to next week for an eligible Current item without a separate next commitment
- **THEN** that occurrence is moved directly to Next without opening the canonical editor
- **AND** the move patch preserves stored progress, text, and stable identity while clearing `carriedOver`
- **AND** the change is persisted through the standard draft save pipeline

#### Scenario: Move keeps a saved next step and never promotes

- **WHEN** the lead selects Move to next week for an eligible Current item that already carries a saved next step
- **THEN** no editor opens; the item stays Current with its description and the saved next step, and the Next lane keeps projecting that plan
- **AND** the acknowledgement rides the ordinary draft save, the continuation-promotion command is not called, and focus returns to the More actions trigger

### Requirement: The Active week control MUST NOT ignore a click after a failed save

While the Overview editor shows a failed save, every Active week radio MUST
either apply the lead's choice or be disabled. An enabled radio MUST NOT ignore
a click. The text the lead typed MUST remain in the editor in both cases.

#### Scenario: a week is chosen after a failed save

- **WHEN** a lead saves an edited item and the save fails
- **AND** the lead clicks the other Active week radio
- **THEN** that radio is selected, or it is disabled
- **AND** the lead's typed text is still in the Description field

### Requirement: A derived Next commitment row exposes no terminal outcome action

A Next-week row that projects the same Current record's commitment
(`focusNextStep`) MUST NOT offer the terminal "Update status" outcome action
in its overflow or its primary status interaction; that record's terminal
progress belongs to its Current occurrence. Genuine Next items and editable
Current items MUST keep their terminal outcome action, and the derived row's
supported week-move action MUST remain available.

#### Scenario: A Current result carries a next-step commitment

- **GIVEN** an editable Current item with a separate next-week commitment
- **WHEN** the derived Next row's actions are rendered
- **THEN** no terminal status action invokes resolution from that row
- **AND** the Current occurrence and genuine Next items keep their terminal
  action

### Requirement: The basic Overview editor MUST state why an invalid plan blocks Save

When the item's next step makes the update invalid, a blocked Save MUST show the
actual validation message in an alert, reveal the next-step field so the lead can
clear it in place, and MUST move focus to that field. The editor MUST keep the
lead's draft until the lead cancels.

#### Scenario: A completed item still carries a next step

- **GIVEN** the Overview editor is open on an item that has a next step
- **WHEN** the lead chooses Done and activates Save update
- **THEN** no update is saved
- **AND** the alert states that a completed item cannot have a next step
- **AND** the next-step field is revealed and focused, with the lead's other edits kept

### Requirement: Expanded reporting units show their entire timeline

A Lead MUST see all rows of an expanded product or activity, including unanswered plans. Every desktop column MUST retain its week heading while the grid scrolls. A gap between records MUST remain visually empty and expose the week-specific empty description to screen readers. These presentation rules supersede the two-row preview and visible dash of the earlier quick-entry layout. The wide product header MUST group the status, record counts and creation action on one line when space permits.

#### Scenario: A product has five timeline rows

- **WHEN** its unit is expanded
- **THEN** all five rows are visible without another disclosure and the three week columns stay aligned
- **AND** collapsing the unit removes its body from keyboard navigation

#### Scenario: A Lead works through last week's plans

- **WHEN** three plans have one answered outcome
- **THEN** the progress strip shows one of three answered and links to the first of the two remaining plans
- **AND** each answer applies to a single plan

### Requirement: Make editing visible before interaction

An editable unit MUST be a distinct card on a plain canvas with its name and actions in the card header. An editable record MUST show a dotted underline on hover and keyboard focus and MUST offer the detail pencil on hover and focus, and at rest on touch devices. On the lead week page the pencil MUST stay visible in a quiet colour on every pointer type and brighten on hover or focus. An empty entry MUST show a bordered input. Unanswered prior plans MUST show the five individual verdicts beside the question. Unit creation MUST remain discoverable while editing is temporarily unavailable and MUST respect read-only permissions.

#### Scenario: A Lead scans a week on a phone

- **WHEN** the Lead opens an editable week
- **THEN** they can locate the input and the detail action without hovering
- **AND** each pending plan offers Done, In progress, Next week, Paused and Won't do

### Requirement: Keep reporting controls compact

The editable overview MUST present its workflow through the three tabs in `Report steps` (`Last week`, `This and next`, `Review`). Secondary controls (fill from a past report, week picker and archived weeks, record visibility, the report assistant) MUST live in one disclosure named `More report actions`. Week and stage labels MUST use This week and Stage. The detailed entry form MUST use Save. The bottom record summary MUST link to individual records in their units while creation stays with the parent. Risk and decision capture MUST use application-styled 44 px choices and a primary save action.

#### Scenario: A Lead looks for a risk or a different report view

- **WHEN** a record is listed in the summary
- **THEN** its link reveals the record at its reporting unit
- **AND** secondary controls are accessible through `More report actions`

#### Scenario: A Lead switches between guided steps without leaving the report

- **WHEN** an editable Lead selects a tab in `Report steps`
- **THEN** the page updates the active step inline while retaining save status, Undo, and the completion action

### Requirement: Overview MUST be compact and contained

At desktop widths of at least 80 rem, all reporting units MUST form a flat
matrix with shared temporal boundaries, thin row separators, and no nested item
card chrome or document-level horizontal overflow. The identity column and the
three temporal columns MUST use four equal flexible tracks. Every cell in a
unit row MUST share that row's computed height. Within an item, description and
tag MUST own the flexible region while continuity and Edit occupy one stable
trailing rail; text growth MUST wrap without moving actions into a separate
column or causing document overflow. A collapsed unit MUST hide its body; an expanded unit MUST show every row
of its timeline inline. At smaller widths the same columns MUST
remain reachable in a contained sequential layout. Disclosure controls MUST
expose `aria-expanded` and `aria-controls`, and collapsed content MUST not
remain keyboard-focusable.

On the lead week page a unit card MUST instead show two columns, `This week` and `Next week`, side by side from a container width of 44rem and stacked below it; a read-only card adds `Last week` above them; the matrix rules above apply to head-like projections.

#### Scenario: Overview renders at desktop width

- **WHEN** Overview renders at 1280 by 900 or 1728 by 962
- **THEN** the three time columns align across reporting units
- **AND** document `scrollWidth` does not exceed `clientWidth`

#### Scenario: Desktop rows contain different amounts of text

- **WHEN** Overview renders at 1280x900 or 1728x962
- **THEN** all four column boundaries align across every reporting unit
- **AND** each cell within a row has equal height
- **AND** the document has no horizontal overflow

#### Scenario: An editable unplanned item wraps

- **WHEN** an unplanned Current item has a multi-line description
- **THEN** the `Unplanned` marker stays with the item's metadata row beneath the description
- **AND** the description, marker, and actions remain readable without overlap

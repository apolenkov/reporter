## MODIFIED Requirements

### Requirement: Risks are the single source of truth for at-risk/blocked

At-risk and blocked states MUST be authored only as risk rows in Risks. Stage chips (`SdlcPipeline` in `apps/web/src/features/period/ui/report-history-toolbar/sdlc-pipeline.tsx`) MUST NOT author an at-risk/blocked state: a chip offers no status menu or At risk/Blocked option, and nobody sets a status by hand: the lead surfaces offer no status editor, and only complete risks raise a status. A covering risk floors the chip's DISPLAYED severity at render, and it stays until the lead resolves the risk in the Risks section. Removing every covering risk returns the chip to its stored On Track or unset status.

#### Scenario: a chip click toggles On Track, never a severity

- **WHEN** the lead looks at a product, stage or activity status
- **THEN** no control changes it, and no status menu or status editor is offered

#### Scenario: a covered chip cannot be set on-track from the chip

- **WHEN** a covering risk floors a stage to at-risk or blocked
- **THEN** the status changes only through the risk in the Risks section

#### Scenario: removing the covering risk un-floors the chip

- **GIVEN** a chip floored to blocked by one covering risk
- **WHEN** the lead deletes that risk in the Risks section
- **THEN** the chip returns to its stored On Track or unset status without chip interaction

### Requirement: Unset stages auto-promote to On Track at submit after a warning

In the browser lead form, any own stage left unset (empty) MUST be promoted to On Track in the payload from `buildLeadSubmitPayload`, mirroring its null→green coercion for project and activity statuses; the submit-confirm dialog MUST warn first with how many stages will be marked On Track, and this client promotion MUST NOT block submit. While editing, an unset stage remains valid. The browser payload MUST send every activity and stage mark as On Track, whatever the draft holds, so that an old red or yellow mark never outlives the risk that explained it. The server `reports.submit` MUST require a non-null traffic light for every stage in its authoritative section projects' ownedStages, matched by both `projectId` and `stageId`; for duplicate pairs the effective last entry MUST satisfy completeness, and a missing entry, omitted status, or null status MUST be rejected with `MISSING_TRAFFIC_LIGHT` before saving, and the section MUST remain unchanged. The server MUST NOT promote missing statuses; borrowed or unowned stages and referenced products MUST NOT add completeness requirements; explicit red, yellow, and green statuses MUST remain admissible when the other submission requirements are met; draft saves MUST still allow unset stages.

#### Scenario: the submit-confirm dialog warns about unset stages

- **GIVEN** a section with two own stages left unset
- **WHEN** the lead opens the submit confirmation
- **THEN** the dialog states 2 stages are not set and will be marked On Track

#### Scenario: confirming submit promotes unset stages to On Track

- **WHEN** the lead confirms submit with unset own stages
- **THEN** those stages are submitted as On Track and submit proceeds

#### Scenario: an old mark is submitted as On Track

- **WHEN** the draft holds a red or yellow stage or activity mark and the lead submits
- **THEN** the mark is sent as On Track, and only complete risks keep the status raised

#### Scenario: no unset stages shows no warning

- **GIVEN** a section where every own stage has a status
- **WHEN** the lead opens the submit confirmation
- **THEN** no unset-stage warning is shown

#### Scenario: direct submit omits an owned stage status

- **GIVEN** a draft section with an assigned owned stage
- **WHEN** `reports.submit` receives no matching stage-status entry, or an omitted or null status
- **THEN** it returns `MISSING_TRAFFIC_LIGHT` identifying the product and stage
- **AND** no section save occurs and the persisted draft remains unchanged

#### Scenario: another product has the same stage identifier

- **GIVEN** two assigned products carry the same owned stage identifier
- **WHEN** the payload supplies that identifier's status for only one product
- **THEN** the other product's stage is rejected as missing with `MISSING_TRAFFIC_LIGHT`

#### Scenario: complete owned-stage statuses are submitted

- **WHEN** every owned stage has an explicit red, yellow or green status and other submit requirements are met
- **THEN** `reports.submit` proceeds without server promotion

#### Scenario: borrowed stages do not expand completeness

- **GIVEN** all own stages have explicit statuses and a borrowed or referenced stage is unset
- **WHEN** the lead submits a payload satisfying the other requirements
- **THEN** the borrowed or referenced stage produces no completeness error

#### Scenario: duplicate owned-stage entries have an unset final value

- **WHEN** a payload duplicates entries for one owned project/stage pair and the last is null or omitted
- **THEN** `reports.submit` rejects that stage with `MISSING_TRAFFIC_LIGHT`
- **AND** an explicit final red, yellow or green remains admissible when the other requirements are met

### Requirement: Severity ranking and the risk floor mapping have one shared core

The system MUST derive every severity worst-of fold and every risk-severity-to-status floor from one shared core in `packages/shared` (`CanonicalStatus` ladder, `worstCanonicalStatus`, `riskSeverityToCanonicalFloor`, and the canonical↔traffic-light adapters); web and API code MUST NOT keep a private precedence table, worst-of fold, severity→floor mapping, or stage and product status derivation.

#### Scenario: One rule change propagates to every surface

- **WHEN** the risk-severity floor mapping changes in the shared core
- **THEN** the lead form, read-model derivation and published snapshot reflect the new mapping with no further edit
- **AND** no file outside `packages/shared` declares a severity precedence table

#### Scenario: Web collapse-down semantics survive the dedup

- **WHEN** a stage carries a manual at-risk/blocked status with no covering risk
- **THEN** `deriveStageStatus` in `packages/shared` returns no status for every surface
- **AND** neither web nor API code keeps its own copy of that branch

#### Scenario: Vocabulary adapters agree

- **WHEN** the same risk/item inputs run through the canonical and traffic-light adapters
- **THEN** the results correspond under `canonicalToTrafficLight`

### Requirement: Slide readiness derives project severity from the unified slide status model

The section-slide readiness model MUST count a real project as blocked or at-risk from the risk-derived product status of that project's section slide badge, before any cross-author foreign health adjustment, and MUST NOT derive project severity from persisted `ReportSectionReadModel.projects[].trafficLight` of a live section. A section frozen by a publication is the only exception: its slide badge shows the published product status. Synthetic cross-product slides MUST NOT contribute a project severity count; project-scoped risk-row counts remain additive and MUST keep contributing independently.

Incomplete risks MUST be excluded before reviewer-facing readiness, product severity and risk-row counts are derived; scoped omission disclosure remains separate. Author-private drafts remain visible to their authorized author and do not floor these statuses.

#### Scenario: Stale unbacked red does not block slide readiness

- **GIVEN** a real project whose persisted traffic light and owned-stage status are red
- **AND** the project has no backing risks
- **WHEN** the section slide model derives the product badge and readiness
- **THEN** the product has no status
- **AND** the project contributes zero to `blockedCount` and `atRiskCount`
- **AND** the slide tone is not blocked by that stale severity
- **AND** the Risk story readiness item is optional and does not say “Explain
  the red or yellow signal”

#### Scenario: A published slide keeps the published status

- **GIVEN** a section frozen by a publication whose product status is red without a backing risk
- **WHEN** the section slide model derives the product badge
- **THEN** the product badge is red
- **AND** the card discloses the unbacked mark

#### Scenario: Risk-backed red remains blocked

- **GIVEN** a real project with a stage covered by one blocked project risk
- **AND** the persisted project traffic light is not red
- **WHEN** the section slide model derives the product badge and readiness
- **THEN** the product badge is red
- **AND** the derived project contributes one to `blockedCount`
- **AND** the blocked risk row keeps its independent count
- **AND** the slide tone is blocked and Risk story readiness is required

#### Scenario: Synthetic cross-product status is not a project count

- **GIVEN** a section projection containing a synthetic cross-product slide
- **WHEN** section readiness counts blocked and at-risk projects
- **THEN** only projected product ids backed by `section.projects` contribute a project count

#### Scenario: Foreign health adjusts the badge but not the project counts

- **GIVEN** a real project whose own section has no backing risks
- **AND** foreign health marks the same product red on the lead deck
- **WHEN** the section slide model derives the badge and readiness
- **THEN** the deck badge reflects the foreign-adjusted status
- **AND** the project contributes zero to `blockedCount` and `atRiskCount`
- **AND** foreign blocked risk rows still contribute exactly once as risk rows

#### Scenario: incomplete risk does not affect reviewer readiness

- **WHEN** a section contains an incomplete blocked risk and no complete risk covering the product
- **THEN** reviewer-facing readiness excludes that risk from product severity and risk-row counts
- **AND** a scoped omission indication is presented separately

### Requirement: One rule derives every product status

`packages/shared` MUST own the only derivation of a stage status and of a product
status. A complete risk that covers a stage sets the stage status to the severity of
the worst such risk. A green mark without a covering complete risk means on track. A red or yellow mark that no complete risk covers says nothing certain, so the stage has no status, and neither has an unmarked stage without a covering complete risk. One such unexplained stage leaves a product that would be on track without a status; a risk alarm still shows. The product status is the worst status of the author's own
stages; a stored product status MUST NOT take part when the author owns a stage.
A product in several sections has the worst of the section statuses.

The lead overview, slides, section preview, report, history, dashboard and trends
MUST show the result of this rule. For the same week, the same sections and the same
filter they MUST show one status per product. A stored product status that an
earlier risk left behind MUST NOT survive the removal of that risk.

The author sees the expected submission in the editor, the submission preview,
their own draft slides and their own draft history row. Before the shared risk
calculation, the author's draft slide uses the same stage defaults as submission.
Personal history counts unmarked draft products as on track. This display MUST
NOT update the draft, override a complete risk or change another author's
section, a submitted report, a publication or a frozen snapshot.

This replaces the clause of `lead-report-controls-integrity` that let dashboards and
slides read the stored product traffic light. That clause contradicted the
requirement of this capability that slides never read it, and it let a red status
stay on screens where no risk explained it.

#### Scenario: One data set gives one answer

- **GIVEN** one live section with a red stage without a risk, a red stage covered by an at-risk risk, a stage covered by a blocked risk, a green stage and an unmarked stage, each on its own product
- **WHEN** the lead overview, slides, preview, report, history and dashboard show the week
- **THEN** every surface answers no status, at risk, blocked, on track and no status for these products

#### Scenario: An incomplete risk raises no alarm

- **WHEN** a stage is unmarked and its only covering risk has no mitigation
- **THEN** the product has no status on every surface

#### Scenario: Removing the last risk clears the alarm

- **GIVEN** a product with an unmarked stage whose blocked risk made it red, and whose red product status was stored by a draft save
- **WHEN** the lead removes the risk
- **THEN** the product has no status on every surface

#### Scenario: A foreign section takes no part

- **WHEN** a section outside the reader's group scope blocks a product
- **THEN** the product status shown to that reader does not change

### Requirement: Published weeks keep their published statuses

A published week MUST show the product statuses frozen with its publication. Reading
a snapshot MUST NOT derive them again, so a change of the rule never rewrites a
published week. The first publication after a reopen freezes the statuses of the rule
in force at that moment. When a frozen red or yellow status has no covering complete
risk of that severity, surfaces MUST disclose the unbacked mark beside it.

#### Scenario: A week was published under the previous rule

- **GIVEN** a snapshot froze a product as red while no risk covered its stages
- **WHEN** the report, slides, history or trends show that week
- **THEN** the product is red, as published
- **AND** the report and slides add the note that no risk is recorded

### Requirement: A mark without a risk is disclosed beside the status

When an author marks a stage red or yellow and no complete risk covers it, every
reader surface (dashboard, report, slides, printed report) MUST show a text note beside the product status: "Unknown: no risk recorded" («Неизвестно: риск не записан»), in the same words for a red and for a yellow mark. The lead week page shows such a unit as "No status" («Нет статуса») without a note. The red mark wins when both apply. The note MUST NOT rely on color alone, MUST NOT raise the status, and MUST NOT enter the counts of blocked or at-risk products and issues.
Summaries MUST state the number of products with such a mark as a separate number
when it is not zero.

The shared builder (`buildEscalationsFromReadSections` in `packages/shared/src/schemas/report/report-escalations.ts`) MUST emit the mark as one typed `unbacked_mark` signal per product across the whole section loop, keyed by `projectId`, with the worst mark color and a deterministic contributing `leadName`. Per-risk `blocked` and `unresolved_risk` escalations are per record, MUST carry a non-empty `stageName`, and MUST NOT change in count or content when a mark is present. Activity-parented records MUST NOT feed any of these signals. Reviewer-facing and published builder inputs MUST exclude incomplete risks; scoped omission counts are disclosed separately and do not assert an absence of risk.

#### Scenario: Two leads mark one product

- **WHEN** one lead marks a stage yellow and a co-owner marks a stage red, and no risk covers either
- **THEN** exactly one `unbacked_mark` signal with the red color is emitted for the product
- **AND** it carries a contributing lead's non-empty `leadName`

#### Scenario: A covered mark needs no note

- **WHEN** a red stage is covered by a complete at-risk risk in a live section
- **THEN** the product is at risk and carries no note

#### Scenario: An activity-parented blocker emits no product signal

- **GIVEN** a section whose only unresolved risk is activity-parented
- **WHEN** `buildEscalationsFromReadSections` runs
- **THEN** it emits no `blocked`, `unresolved_risk` or `unbacked_mark` signal

#### Scenario: An answer or snapshot of the earlier rule is read

- **WHEN** a weekly report answer still carries an `at_risk` call-out for a red product
- **THEN** it reads as a red `unbacked_mark`, unless the same author has a `blocked` escalation for that product in the same answer
- **AND** a snapshot published under the earlier rule reads back with its published red status

#### Scenario: The live and published surfaces stay in parity

- **WHEN** the same sections reach the builder on the live and published-snapshot paths
- **THEN** both surfaces receive the same single mark per product

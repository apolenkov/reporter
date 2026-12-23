## ADDED Requirements

### Requirement: One rule derives every product status

`packages/shared` MUST own the only derivation of a stage status and of a product
status. A complete risk that covers a stage sets the stage status to the severity of
the worst such risk. A marked stage without a covering complete risk is on track,
whatever color the mark has. A stage without a mark and without a covering complete
risk has no status. The product status is the worst status of the author's own
stages; a stored product status MUST NOT take part when the author owns a stage.
A product in several sections has the worst of the section statuses.

The lead overview, slides, section preview, report, history, dashboard and trends
MUST show the result of this rule. For the same week, the same sections and the same
filter they MUST show one status per product. A stored product status that an
earlier risk left behind MUST NOT survive the removal of that risk.

This replaces the clause of `lead-report-controls-integrity` that let dashboards and
slides read the stored product traffic light. That clause contradicted the
requirement of this capability that slides never read it, and it let a red status
stay on screens where no risk explained it.

#### Scenario: One data set gives one answer

- **GIVEN** one live section with a red stage without a risk, a red stage covered by an at-risk risk, a stage covered by a blocked risk, a green stage and an unmarked stage, each on its own product
- **WHEN** the lead overview, slides, preview, report, history and dashboard show the week
- **THEN** every surface answers on track, at risk, blocked, on track and no status for these products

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
- **AND** the report and slides say that it is marked red without a recorded blocker

### Requirement: A mark without a risk is disclosed beside the status

When an author marks a stage red or yellow and no complete risk covers it, every
surface that shows the product status MUST show a text note beside it: marked red
without a recorded blocker, or marked yellow without a recorded risk. The red note
wins when both apply. The note MUST NOT rely on color alone, MUST NOT change the
status, and MUST NOT enter the counts of blocked or at-risk products and issues.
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

## MODIFIED Requirements

### Requirement: Severity ranking and the risk floor mapping have one shared core

The system MUST derive every severity worst-of fold and every risk-severity-to-status floor from one shared core in `packages/shared` (`CanonicalStatus` ladder, `worstCanonicalStatus`, `riskSeverityToCanonicalFloor`, and the canonical↔traffic-light adapters); web and API code MUST NOT keep a private precedence table, worst-of fold, severity→floor mapping, or stage and product status derivation.

#### Scenario: One rule change propagates to every surface

- **WHEN** the risk-severity floor mapping changes in the shared core
- **THEN** the lead form, read-model derivation and published snapshot reflect the new mapping with no further edit
- **AND** no file outside `packages/shared` declares a severity precedence table

#### Scenario: Web collapse-down semantics survive the dedup

- **WHEN** a stage carries a manual at-risk/blocked status with no covering risk
- **THEN** `deriveStageStatus` in `packages/shared` returns on-track for every surface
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
- **THEN** the product badge is green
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

## REMOVED Requirements

### Requirement: The project-level flagged-red escalation is emitted once per red product

**Reason**: Under the single rule a product is red only when a complete blocked risk covers its stage, and that risk already has its own escalation. A product-level red signal without a risk can no longer exist in a live week.
**Migration**: The `at_risk` escalation type becomes `unbacked_mark`; see "A mark without a risk is disclosed beside the status".

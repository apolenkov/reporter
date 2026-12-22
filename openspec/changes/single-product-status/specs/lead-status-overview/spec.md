## MODIFIED Requirements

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

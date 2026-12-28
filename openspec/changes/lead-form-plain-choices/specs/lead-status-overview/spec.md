## MODIFIED Requirements

### Requirement: Overview status MUST reuse canonical health semantics

A Product header MUST use the current risk-floored owned-stage status and stage
coverage. An Activity header MUST use its independent Activity status and
linked-Product labels. Activity health MUST NOT change the status of a linked
Product. The Overview MUST use the canonical on-track, at-risk, blocked, and
no-status vocabulary and color tokens. A Product whose stage is marked red or
yellow without a covering risk MUST have no status unless a risk alarms; the lead page adds no note to it. The mark MUST NOT raise the Product status or the at-risk and blocked counts, and the Report health summary MUST state the number of such Products separately. The summary MUST render a visible health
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
- **THEN** the Product has no status and no health badge
- **AND** its week card reads `No status`

#### Scenario: A unit requires attention

- **WHEN** a unit is `at-risk` or `blocked`
- **THEN** the canonical label, tone, and dot are rendered once

### Requirement: Last week retains earlier work

The lead MUST be able to answer prior plans and replan older open work on Last week. This and next MUST NOT repeat the register, source, progress, legend or health summary. A unit status MUST NOT offer a manual status control: complete risks raise it.

#### Scenario: Earlier work exists

- **WHEN** the lead opens Last week
- **THEN** pending plans and older open items are available without duplication
- **AND** completed and cancelled history remains accessible

### Requirement: Make editing visible before interaction

An editable unit MUST be a distinct card on a plain canvas with its name and actions in the card header. An editable record MUST show a dotted underline on hover and keyboard focus and MUST offer the detail pencil on hover and focus, and at rest on touch devices. On the lead week page the pencil MUST stay visible in a quiet colour on every pointer type and brighten on hover or focus. An empty entry MUST show a bordered input. Unanswered prior plans in the week grid MUST show the five individual verdicts beside the question; on the `Last week` tab each row MUST offer them in one field that opens the list of answers. Unit creation MUST remain discoverable while editing is temporarily unavailable and MUST respect read-only permissions.

#### Scenario: A Lead scans a week on a phone

- **WHEN** the Lead opens an editable week
- **THEN** they can locate the input and the detail action without hovering
- **AND** each pending plan offers Done, In progress, Next week, Paused and Won't do
- **AND** tab order follows the visible record controls and title when the title wraps below them
- **AND** an unavailable move arrow explains the restriction without a pressed background

#### Scenario: The previous week has no visible report

- **WHEN** the preceding period is absent, its section is unavailable or a published snapshot cannot be read
- **THEN** the empty week explains the corresponding reason without revealing another author's data

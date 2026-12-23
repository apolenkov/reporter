## MODIFIED Requirements

### Requirement: Lead Report MUST expose a problem-first health pulse

Canonical Lead Report MUST use one compact pulse near Status overview instead
of separate lower Product Status and Activities editing accordions.
The pulse MUST show affected units and concrete stage or activity locations,
ordered blocked, at risk, then missing status. Counts MUST identify current
reporting units as their denominator and exclude historical-only units.
Missing status MUST be counted independently, including partly unreported
products, and MUST NOT be presented as healthy coverage.

#### Scenario: A blocked product also has unreported stages

- **WHEN** a current product has a blocked stage and an unset stage
- **THEN** the unit contributes once to blocked and once to missing status
- **AND** both problem and missing-stage locations remain visible
- **AND** risk records and stages are not added to the unit denominator

#### Scenario: Activity health is independent

- **WHEN** an activity has a risk-backed severity
- **THEN** its pulse health uses the current section and canonical risk floor
- **AND** it does not raise the status of a linked product
- **AND** it does not display SDLC stages

### Requirement: Lead Report MUST expose one compact read-only health pulse

Canonical Lead Report MUST replace its lower Product Status and Activities status-editing accordions with one compact health pulse near the weekly overview. By default the pulse MUST render as one summary line that names the counts of blocked, at-risk and missing-status units with their denominators, and MUST expand on demand to identify affected reporting units and concrete stage or activity locations before healthy detail. While the disclosure is closed, only the summary line MUST be mounted; attention entries and their inspection controls MUST render only after it opens. Closing the disclosure MUST remove those entries from the reading and keyboard order. It MUST distinguish blocked, at-risk and missing-status information without implying that missing data is healthy. Its totals MUST name their denominator and count each current unit once per stated category, without including historical-only units.

#### Scenario: Problems exist across a product and an activity

- **WHEN** a product has a blocked stage and an activity is at risk
- **THEN** the summary line states one blocked and one at-risk unit
- **AND** expanding the pulse shows both units and their problem locations
- **AND** the activity signal does not raise any linked product's health
- **AND** the pulse offers no status-changing controls

#### Scenario: Some stages have not been reported

- **WHEN** a product has one green stage and other unset stages
- **THEN** missing stage coverage remains visible as missing information in the summary and in the expanded view
- **AND** the pulse does not claim that every stage is healthy

#### Scenario: Nothing is wrong

- **WHEN** no unit is blocked, at risk or missing a status
- **THEN** the summary line states that all current units are reported healthy with their count

#### Scenario: The health disclosure is opened and closed

- **WHEN** the lead opens the Report status disclosure
- **THEN** affected units and their inspection actions become available
- **AND** closing it removes the attention entries and their controls while preserving the summary and draft

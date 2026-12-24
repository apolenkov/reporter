## ADDED Requirements

### Requirement: By-lead groups start with the leads in trouble

In the by-lead view of the head and viewer report, the lead groups in the report
body MUST render leads with a blocked product first, then leads with a product at
risk, then all others. Leads of one rank MUST keep the order of the report
sections. The submitted-only filter MUST NOT change this rule: it ranks the
products that remain under it.

#### Scenario: A blocked lead moves up

- **WHEN** the report sections arrive as an on-track lead, an at-risk lead, a lead without a status and a blocked lead
- **THEN** the groups read blocked, at-risk, on track, without a status

#### Scenario: Equal ranks keep their order

- **WHEN** two leads have a blocked product
- **THEN** they keep the order of their report sections

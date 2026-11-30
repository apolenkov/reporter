# lead-section-draft-payload Specification

## Purpose

Define which risks and decisions an author can save as drafts and which risks and decisions can appear in a published report.

## Requirements

### Requirement: Authors can save incomplete risks and decisions as drafts

The draft-save payload MUST include a risk or decision with valid primary text, eligible context, explicit risk severity or authoritative decision owner, even when risk impact, mitigation or decision impact is absent; absent detail is null. Invalid primary text and ineligible context MUST NOT be claimed as saved. An existing incomplete row omitted from a replacement MUST cause rejection of the write unless its stable identity is explicitly deleted; the server enforces this for old clients too. Section submission requires complete records. Publication MUST omit a risk if its impact or mitigation is blank. It MUST omit a decision if its impact is blank.

#### Scenario: An author saves a risk with blank impact as a draft

- **GIVEN** a risk with valid primary text, eligible context, explicit severity, non-empty mitigation and whitespace-only impact
- **WHEN** the section is converted via `sectionToDraftPayload`
- **THEN** the risk is included with null impact and remains visibly incomplete until completed

#### Scenario: A report is published while a draft risk has no impact

- **GIVEN** a draft risk whose impact is null
- **WHEN** an eligible report is published
- **THEN** the published report excludes that risk and the incomplete draft remains available to its author

#### Scenario: Publication omits a risk missing mitigation and a decision missing impact

- **GIVEN** a draft risk with impact but no mitigation and a draft decision with no impact
- **WHEN** an eligible report is published
- **THEN** neither record appears in the published report and both remain available to their author as incomplete drafts

#### Scenario: A fully-filled risk is included in the payload

- **WHEN** a risk row has non-empty `risk`, `impact`, and `mitigation`
- **THEN** it is included in the payload's `risks` array

#### Scenario: An author saves a decision with blank impact as a draft

- **WHEN** a decision has valid primary text, eligible context and authoritative owner but no impact
- **THEN** it is included with null impact as an incomplete draft, not presented as complete
- **AND** missing primary text or invalid context is not represented as saved

#### Scenario: Replacement omits a persisted incomplete row

- **WHEN** an old or new client omits a persisted incomplete row without explicit deletion
- **THEN** the server rejects the write without committed mutation

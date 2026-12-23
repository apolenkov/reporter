## ADDED Requirements

### Requirement: A publication keeps the stage statuses its readers saw

A publication MUST store, for every own stage of every section, the stage status
the single rule of `status-risk-unification` gives at that moment, next to the
author's mark. Slides, co-author projections and the lead overview of a published
week MUST show the stored status and MUST NOT derive it again. A snapshot without
stored stage statuses MUST stay readable; its stages follow the current rule. The
stored status MUST NOT widen the shared-product scope of a co-author's reader.

#### Scenario: The rule changes after publication

- **GIVEN** a week was published with a co-author's stage shown as blocked
- **WHEN** the current rule gives that stage another status
- **THEN** the lead's slides of that week still show it as blocked

#### Scenario: A stage had no status at publication

- **WHEN** a published stage was stored without a status
- **THEN** the slide shows it without a status

#### Scenario: A snapshot is older than the stored statuses

- **WHEN** a lead opens a week published before stage statuses were stored
- **THEN** the week opens and its stages follow the current rule

#### Scenario: A lead shares no product with the author

- **WHEN** a lead of another group reads the same published week
- **THEN** no stage status of that author is returned

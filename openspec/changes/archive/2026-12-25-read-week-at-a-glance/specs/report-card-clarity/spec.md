## ADDED Requirements

### Requirement: Published and archived reports open content sections by default

The shared report body SHALL render every product section with content expanded on first display when the report is published or archived. Empty product sections SHALL keep no expandable panel, and a live or reopened, non-archived report SHALL keep its current collapsed default. Readers SHALL still be able to collapse and reopen a section manually.

#### Scenario: A reader opens a published report

- **WHEN** the report period is published and a product section has content
- **THEN** that section renders expanded on first display

#### Scenario: A reader opens an archived report

- **WHEN** the report is archived and a product section has content
- **THEN** that section renders expanded on first display

#### Scenario: A live report keeps the collapsed default

- **WHEN** the report is live and no product is targeted for navigation
- **THEN** product content sections stay collapsed until the reader opens one

#### Scenario: A published report keeps empty sections closed

- **WHEN** a product has no report content in a published report
- **THEN** it does not render an expandable panel

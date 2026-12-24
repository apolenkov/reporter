## ADDED Requirements

### Requirement: The report page MUST keep its controls in the header and tabs

The head's and observer's report in document view MUST NOT render the bordered context toolbar. Period
arrows, `Slides`, the "more" menu (week list and archived periods) and the `Document actions` group MUST sit
in the header; product or lead scope and reading or review MUST be tabs under it. This applies instead of the
head surface split of "Document actions render on the page header line; the toolbar holds the context-control
bar". Slides and lead surfaces keep their toolbar.

#### Scenario: A head opens review for an open period

- **WHEN** a head opens the report of an open period
- **THEN** Publish sits in the document actions of the header
- **AND** no context toolbar is rendered

## ADDED Requirements

### Requirement: Overview and trends placeholders reserve the loaded geometry

The lead overview placeholder MUST reserve the loaded records section and its
`overview-record` rows: its placeholder rows MUST use the same row height and
section landmarks as the loaded overview instead of generic short cards. The
trends placeholder MUST reserve the changes block position above the tables,
with the same card frame and a body placeholder, so the tables do not move down
when history arrives on a phone.

#### Scenario: The lead overview finishes loading on a wide screen

- **WHEN** the lead status overview replaces its placeholder on a computer
- **THEN** the records section and `overview-record` row positions keep their
  place within the loading skeleton contract
- **AND** the placeholder does not grow into short generic cards

#### Scenario: Trends loads on a phone

- **WHEN** the trends history query resolves after the page renders
- **THEN** the changes block occupies the placeholder slot that was already
  reserved
- **AND** the table sections below it do not jump down

### Requirement: Overview week tabs and data-week are always in the markup

The overview week grid MUST render its week tabs and `data-week` attribute on
the first server render and after hydration on every width. Whether the week
tabs and only the active week's lanes are visible MUST be decided by the
container query CSS, not by a post-hydration width observer.

#### Scenario: The overview opens on a phone

- **WHEN** a lead opens the overview on a narrow screen
- **THEN** the server and hydrated markup contain the same week tabs and
  `data-week`
- **AND** the container query hides inactive lanes without a reflow after
  hydration
- **AND** switching tabs updates `data-week` without resizing

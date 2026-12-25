## ADDED Requirements

### Requirement: Head Slides mode keeps the document report header

The head report in Slides mode MUST render the same report header as document
mode: the week breadcrumb, the lifecycle and submission badge, the report title
with its department context label, and the browser tab title from the same
week-and-range source. Only the report body changes between modes.

#### Scenario: head opens Slides mode

- **WHEN** the head opens a report in Slides mode
- **THEN** the header shows the week and range breadcrumb and the lifecycle and
  submitted-count badge
- **AND** the browser tab title names the week and range like document mode
- **AND** the header keeps the report title and department context label

## ADDED Requirements

### Requirement: CI exports a PDF through the real renderer

A browser-e2e shard SHALL request the PDF export of a published report from the
running application, with a Gotenberg service pinned to the same digest as local
development, and SHALL fail unless the downloaded file is a PDF whose extracted
text contains a line of that report and its report ID.

#### Scenario: The renderer works

- **WHEN** the export job completes and the downloaded text contains the report line and ID
- **THEN** the step succeeds

#### Scenario: No document is produced

- **WHEN** the renderer is unreachable or the export job fails
- **THEN** the step fails and the pull request check is red

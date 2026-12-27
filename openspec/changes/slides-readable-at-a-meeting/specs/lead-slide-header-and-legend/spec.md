## ADDED Requirements

### Requirement: Footer legend explains record statuses

The slide footer MUST render a second legend line for record statuses after
the contributor legend. It MUST list the status glyph and status name for every
status tone present on the slide (in progress, done, paused, at risk, blocked,
postponed) using the same glyph shapes as the rows and the product header
status glyphs.

#### Scenario: slide has paused and blocked rows

- **WHEN** a slide renders rows in several statuses
- **THEN** the footer legend shows each status present with its glyph and name
- **AND** it does not list statuses absent from the slide

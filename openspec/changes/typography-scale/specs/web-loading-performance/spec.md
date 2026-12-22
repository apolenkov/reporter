## MODIFIED Requirements

### Requirement: Application fonts are self-hosted through next font

The root layout MUST load Onest through `next/font` with both its cyrillic and latin subsets so Russian and English interface text render in one typeface with working tabular figures. The sign-in page MUST load the display font Literata through `next/font` with the same subsets, and other routes MUST NOT load it. The application MUST NOT render a blocking `fonts.googleapis.com` stylesheet or preconnect tags.

#### Scenario: The root document renders

- **WHEN** any application route is loaded
- **THEN** the interface font variable is applied through Next-generated font assets
- **AND** no Google Fonts network stylesheet is required for first render

#### Scenario: The sign-in page renders

- **WHEN** a visitor opens the sign-in page
- **THEN** its wordmark and headings use Literata

#### Scenario: A signed-in route renders

- **WHEN** a user opens a report, dashboard or admin route
- **THEN** the route does not request the display font

#### Scenario: A screen mixes Russian and English text

- **WHEN** a table row shows a Russian name beside an English label and a number
- **THEN** all of it renders in Onest without a second typeface for the Cyrillic part
- **AND** digits styled as tabular have equal advance widths

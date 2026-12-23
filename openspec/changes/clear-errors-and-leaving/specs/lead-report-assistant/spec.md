## ADDED Requirements

### Requirement: Assistant Markdown headings stay below the page heading

Headings in the report assistant answer MUST start at level three (`h3`) and MUST NOT render a level-one or
level-two heading, so the answer cannot add a second page title.

#### Scenario: The assistant answers with first- and second-level headings

- **WHEN** an answer contains a `#` heading and a `##` heading
- **THEN** they render as `h3` and `h4`
- **AND** the answer contains no `h1` or `h2`

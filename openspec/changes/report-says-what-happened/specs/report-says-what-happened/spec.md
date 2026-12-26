## ADDED Requirements

### Requirement: The portfolio overview is a dense table of contents

The Portfolio Overview band MUST be a dense table of contents linking each
content-bearing product (or lead in lead scope) to its section instead of
repeating the section cards' status, leads and counts. Products without detailed
content MUST NOT appear as overview links; the Sections list accounts for them
in its no-updates disclosure. A link MUST tell its status by an icon shape and in
its accessible name, and in visible words from the `sm` breakpoint up, and MUST keep the notes that only the overview can give:
another group's product and what drafts change. The band heading MUST be an `h2`. Its sentence
about the section filter MUST render only when the section filter is shown.

#### Scenario: Content-bearing products are dense links

- **WHEN** a head opens a live report in product scope
- **THEN** the overview lists content-bearing products as compact links
- **AND** the heading is an `h2`
- **AND** selecting a link navigates to that product section

#### Scenario: Overview notes survive the dense layout

- **WHEN** drafts change a product's status and every reporting section belongs to another group
- **THEN** its link shows both notes under the product name
- **AND** its accessible name states the status in words

#### Scenario: Empty products are not repeated in the overview

- **WHEN** a product has no detailed content
- **THEN** it is absent from the overview links
- **AND** the Sections no-updates disclosure accounts for it

#### Scenario: The filter sentence follows the filter

- **WHEN** the report has no section filter
- **THEN** the sentence about the section filter is absent from the overview
- **WHEN** the section filter is shown
- **THEN** the sentence is present

#### Scenario: Nothing to open

- **WHEN** no product or lead has a section to open
- **THEN** the overview is not rendered

### Requirement: Report headings, titles and acknowledgement placement

"Portfolio Overview" MUST be an `h2`. A product section heading MUST be an `h3`
with the section button inside. Report, Trends and History routes MUST keep their
own browser tab titles through the shared organization title template. The
acknowledgement action MUST read "Mark as read" and after activation "Read"
(Russian: "Отметить прочитанным" and "Прочитано") and MUST render after the report
content for every role, never in the header action cluster.

#### Scenario: Headings expose the report structure

- **WHEN** a report renders with portfolio overview and product sections
- **THEN** "Portfolio Overview" is an `h2`
- **AND** each product section is an `h3` containing its disclosure button

#### Scenario: Acknowledgement follows the content

- **WHEN** a head or viewer opens a live report with acknowledgement groups
- **THEN** the "Mark as read" control renders after the report content
- **AND** activating it shows "Read"

#### Scenario: The read mark on an empty live report

- **WHEN** a live report has acknowledgement groups and no content
- **THEN** the control renders after the empty state

#### Scenario: The read mark stays off paper

- **WHEN** the report is printed
- **THEN** neither the control nor the names of those who have read it are printed

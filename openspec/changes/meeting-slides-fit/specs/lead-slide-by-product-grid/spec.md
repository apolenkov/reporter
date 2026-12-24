## MODIFIED Requirements

### Requirement: One slide article renders every deck slide

The status deck MUST render every slide of the head, the viewer and the lead through
one slide view and one deck in `apps/web/src/features/slides`. The deck MUST NOT keep
a separate article for a role, a scope or the head's own section.

#### Scenario: head section slide uses the same layout

- **WHEN** the deck reaches a product of the head's own section
- **THEN** it renders with the same slide view as any other product

### Requirement: Product and lead scopes reuse the same article layout

Consuming shells MUST own Product/Leads scope selection. In Product scope the deck
MUST have the slides of each product. In Leads scope and in a lead's own deck it MUST
have the slides of each product of a section, in the order of the section. All of
them MUST use the same slide view.

#### Scenario: scoping to products

- **WHEN** the head or viewer surface is in Product scope
- **THEN** a product with records of several leads has its slides once

#### Scenario: scoping to leads

- **WHEN** the head or viewer surface is in Leads scope
- **THEN** each product of a lead with records has its own slides, which name the lead
- **AND** the closing slide lists products without records and names their leads

## REMOVED Requirements

### Requirement: Slide reading order is header, priorities, column headers, products

**Reason**: A slide holds one product, risks come first and there is no priority strip.

**Migration**: See `meeting-slide-layout`, "Slide columns start with blockers and risks".

### Requirement: Canvas is auto-height with a bounded width

**Reason**: The slide no longer grows with its content or scrolls in fullscreen.

**Migration**: See `meeting-slide-layout`, "A product slide fits the meeting screen" and "Slides stack on narrow screens".

### Requirement: Product cards expose status without relying on color

**Reason**: There are no product cards; the header shows the status by icon and word.

**Migration**: See `meeting-slide-layout`, "The slide header names the product once with whole-product counts".

### Requirement: Subsections share one four-column grid

**Reason**: Records of a product and its directions stand in common columns, and empty cells are gone.

**Migration**: See `meeting-slide-layout`, "Slide columns start with blockers and risks".

### Requirement: Item rows attribute author, priority, status, and stage

**Reason**: The author is named in words after the text; badges, frames and stage marks are gone.

**Migration**: See `meeting-slide-layout`, "Slide columns start with blockers and risks".

### Requirement: Stage watermarks and cell ordering follow the canonical stage order

**Reason**: Stages are not shown on a slide. They stay in the report and on paper.

**Migration**: See `meeting-slide-layout`, "Printing the slides page puts every record on paper".

### Requirement: A hovered slide mark's tooltip MUST NOT outlive its anchor

**Reason**: Rows show the complete text and author, so slides have no hover tooltips.

**Migration**: None.

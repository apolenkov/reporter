# portfolio-content-presence Specification

## Purpose

Keep portfolio navigation enabled for products with meaningful detailed
content, including decisions, priorities, and Needs Attention text.

## Requirements

### Requirement: Portfolio navigation follows detailed product content

The weekly-report portfolio overview SHALL be a dense table of contents that links each content-bearing product (and each content-bearing lead in lead scope) to its mounted section. A product is treated as having content when the detailed product contains a current item, next item, risk, decision, priority, or non-blank Needs Attention text. Displayed item and risk counters MUST NOT act as a narrower substitute for this content-presence contract. A product without detailed content MUST NOT render as an overview link; the Sections list accounts for it in its "No updates: N" disclosure. Status badge glyphs, when rendered, MUST be decorative and hidden from assistive technology.

#### Scenario: Decision-only product remains navigable

- **WHEN** a product has one decision and no current items, next items, or risks
- **THEN** its overview link is present and enabled
- **AND** selecting the link navigates to its mounted detailed product section

#### Scenario: Truly empty product remains muted

- **WHEN** a product has no items, risks, decisions, priorities, or Needs Attention text
- **THEN** it is absent from the overview links
- **AND** the Sections no-updates disclosure accounts for it

#### Scenario: Decorative status glyph is hidden from assistive technology

- **WHEN** a portfolio overview entry renders a decorative status glyph
- **THEN** the glyph has `aria-hidden="true"` so it is omitted from the link accessible name
- **AND** the entry's accessible name still names the product or lead

## ADDED Requirements

### Requirement: The Blocked & At Risk dashboard block previews the first three issues

The Blocked & At Risk block on the head dashboard MUST show the first three
issues with their product, stage, assignee, reason and severity label without
expanding. Blocked issues MUST be ordered before at-risk issues before the
preview is selected, preserving relative order within each severity. A product
card header severity and assignee line MUST summarize every issue of that
product, including issues hidden from the preview. At narrow widths the reason
MUST occupy its own full-width row below the stage and severity instead of
shrinking to a zero-width column. When more issues exist, the remaining issues
MUST sit behind one button that expands the complete per-product grouped list.
When expanded, the existing per-product cards MUST render all issues; a collapse
control MUST return to the preview. The header MUST remain a labelled summary
and count without a title-only explanation.

#### Scenario: Four issues exist

- **WHEN** the head opens the dashboard with four issues
- **THEN** the first three ordered issues show their reason without expansion
- **AND** the fourth issue is not shown until the head activates the show-more
  button
- **AND** expanding shows every issue in its per-product card

#### Scenario: A blocked issue follows three at-risk issues

- **WHEN** the first author has three at-risk issues and a second author has a
  blocked issue
- **THEN** the blocked issue is visible first in the preview

#### Scenario: A product has hidden issues

- **WHEN** a product's visible preview issues hide another issue of the same
  product
- **THEN** the product card header severity and assignee line still account for
  every issue of that product

#### Scenario: The block renders on a narrow screen

- **WHEN** an issue row renders at 360 CSS pixels with enlarged text
- **THEN** the reason sits in its own full-width row below the stage and severity

#### Scenario: No issues exist

- **WHEN** the dashboard has no blocked or at-risk issues
- **THEN** the block shows its heading and zero count
- **AND** no expand or collapse control is rendered

## ADDED Requirements

### Requirement: Trends tables fit narrow screens

At 390 CSS pixels the history table SHALL show the name column and at least two
complete week columns without scrolling the page, also with a gap column
between them. At 360 CSS pixels with text
size at 160% the document SHALL NOT scroll horizontally; only the table wrapper
SHALL scroll. Touch targets SHALL stay at least 44px and status words SHALL stay
visible. On a phone the sticky name column SHALL be no wider than 40% of the
visible table width, SHALL hyphenate Russian words by syllables, and each data
column SHALL be wide enough for the "No status" label to fit whole inside its
cell.

#### Scenario: A phone shows two weeks

- **WHEN** Trends renders at 390 CSS pixels
- **THEN** the name column and at least two week columns are visible

#### Scenario: Large text on a narrow phone

- **WHEN** Trends renders at 360 CSS pixels with 160% text
- **THEN** the page has no horizontal overflow and the table wrapper scrolls
- **AND** the name column takes at most 40% of the visible table width and hyphenates long words
- **AND** the data column holds the "No status" label whole

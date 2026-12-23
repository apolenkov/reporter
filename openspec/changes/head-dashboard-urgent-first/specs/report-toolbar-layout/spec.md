## ADDED Requirements

### Requirement: Phone report headers put the primary document action first and full width

At 360 and 390 CSS pixel widths, the report header action group MUST render the
primary document action first in the markup and DOM order on a full-width row,
with secondary document actions below it in centred rows or in a menu. Action
order MUST NOT be changed with CSS `order`. Secondary button labels MUST be
centred, count badges MUST keep only the count with its caption on one line while
the lifecycle phrase may wrap, and visual separators MUST NOT end a wrapped line.

#### Scenario: Head opens an editable report on a phone

- **WHEN** the report header renders at 360 or 390 CSS pixels
- **THEN** the primary action is the first row and spans the full width
- **AND** every secondary document action sits below it with its label centred
- **AND** the primary action precedes secondary slots in the DOM
- **AND** no action slot relies on CSS `order`

#### Scenario: A count or separator wraps at a narrow width

- **WHEN** the header counter or queue metadata has to wrap at a narrow width
- **THEN** only the counter number and its caption stay on one line
- **AND** the surrounding label phrase may wrap
- **AND** the visual separator never appears at the end of a line

### Requirement: Period arrow controls start their accessible name with the visible label

Period navigation arrow controls MUST keep an accessible name that begins with
their visible label in every language, so voice control can address the visible
word.

#### Scenario: A Russian report toolbar shows period arrows

- **WHEN** the Russian report toolbar renders Previous and Next period controls
- **THEN** each control's accessible name starts with the visible word on that
  control

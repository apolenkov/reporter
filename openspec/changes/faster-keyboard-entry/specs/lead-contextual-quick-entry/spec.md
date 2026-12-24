## ADDED Requirements

### Requirement: A record opened for editing continues its text

The record text editor opened from a record's title MUST place the caret after the existing text.

#### Scenario: A lead adds words to a saved record

- **WHEN** a lead opens a record's text and types
- **THEN** the typed words follow the existing text

### Requirement: A quick jump reaches the new-record field

A lead's quick jump to a product MUST focus the new-record field of this week, and the palette MUST offer each product a second entry that focuses the field of the next week. The target field MUST be shown first: a collapsed card opens and a narrow week table selects the week. A product without such a field MUST take the focus itself. The head and viewer reports MUST keep focusing the product header and MUST NOT offer the next-week entry. Following a link or opening an address MUST NOT move the focus into a field.

#### Scenario: A lead jumps to a product

- **WHEN** a lead picks a product in the quick-jump palette
- **THEN** the new-record field of this week for that product has the focus

#### Scenario: A lead plans the next week of a product

- **WHEN** a lead picks the next-week entry of a product
- **THEN** the next-week field of that product has the focus

#### Scenario: A product has no new-record field

- **WHEN** a lead picks a product of a report that takes no new records
- **THEN** the product card has the focus

### Requirement: Submitting from the header takes one button

The header submit control MUST keep the focus when it opens Review, and pressing it again on Review MUST ask to confirm the submission.

#### Scenario: A lead submits from the keyboard

- **WHEN** a lead with a ready report presses the header submit control twice
- **THEN** the second press opens the submission confirmation

# lead-contextual-quick-entry Specification

## Purpose

Keeps a Lead in context when a quick entry grows into a detailed record: the form retains the entry week, and narrow risk and decision capture stays usable on a phone.

## Requirements

### Requirement: A repeated quick entry warns instead of saving quietly

Creating a new item whose text repeats an existing entry of the same parent and week — ignoring casing and repeated spaces — MUST NOT save quietly. The save MUST be held with a visible "already exists" notice that offers to add it anyway, and the form MUST stay open with its text so nothing typed is lost. Editing an existing record and parents or weeks with no comparable entries MUST be unaffected.

#### Scenario: The lead re-enters a record the week already has

- **WHEN** the lead saves a new item whose text matches an existing entry of the same product and week except for casing or spacing
- **THEN** nothing is saved and the lead sees that the record already exists
- **AND** choosing Add anyway saves the entry and closing the notice keeps the typed text in the form

### Requirement: Contextual details retain the entry week

The detailed form opened from quick entry MUST retain and display the source week, without offering a second week selector. Narrow risk and decision creation MUST use a keyboard-accessible single-choice control styled for the application, identify the optional detail fields and retain the existing draft rules.

#### Scenario: A Lead opens More details from Next week

- **WHEN** the Lead enters text and opens More details
- **THEN** the form identifies Next week, preserves the text and saves to that week

#### Scenario: A Lead switches record type on a phone

- **WHEN** the Lead selects Decision in the short risk form
- **THEN** the typed text and eligible context survive and the decision fields appear

### Requirement: A record opened for editing continues its text

The record text editor opened from a record's title MUST place the caret after the existing text.

#### Scenario: A lead adds words to a saved record

- **WHEN** a lead opens a record's text and types
- **THEN** the typed words follow the existing text

### Requirement: A quick jump reaches the new-record field

A lead's quick jump to a product MUST focus the new-record field of this week, and the palette MUST offer a second entry, focusing the field of the next week, for each product whose next-week field is on the page when the palette opens. The target field MUST be shown first: a collapsed card opens and the target input receives focus directly in the stacked layout on narrow screens. A product without such a field MUST take the focus itself. When a jump arrives from another page and the card renders before its field, the focus MUST wait for the field for the same time it waits for the card, take the card only after that, and stay where it is once the user presses a key or the pointer. The head and viewer reports MUST keep focusing the product header and MUST NOT offer the next-week entry. Following a link or opening an address MUST NOT move the focus into a field.

#### Scenario: A lead jumps to a product

- **WHEN** a lead picks a product in the quick-jump palette
- **THEN** the new-record field of this week for that product has the focus

#### Scenario: A lead plans the next week of a product

- **WHEN** a lead picks the next-week entry of a product
- **THEN** the next-week field of that product has the focus

#### Scenario: A report takes no new records

- **WHEN** a lead opens the palette on a submitted or read-only report
- **THEN** no product offers a next-week entry

#### Scenario: The card renders before its editor

- **WHEN** a lead jumps to a product from another page and its field renders after its card
- **THEN** the field takes the focus once it renders

#### Scenario: A product has no new-record field

- **WHEN** a lead picks a product of a report that takes no new records
- **THEN** the product card has the focus

### Requirement: Submitting from the header takes one button

The header submit control MUST keep the focus when it opens Review, and pressing it again on Review MUST ask to confirm the submission.

#### Scenario: A lead submits from the keyboard

- **WHEN** a lead with a ready report presses the header submit control twice
- **THEN** the second press opens the submission confirmation

# lead-slide-header-and-legend Specification

## Purpose

Defines the slide article header summary, the priority strip, counter labels, the contributor legend and the summaries that cover every visible own record.

## Requirements

### Requirement: Header summarizes the owner's period

The header MUST show: a worst-status pill derived from all product, activity, and risk
signals on the slide, the owner's name, counters for current items, risks, and
priorities, and an "N of M products on track" chip. A slide with blocked or
at-risk signals MUST retain that severity in the summary even when it has no
current or next items. The on-track chip MUST be omitted when the slide covers
one product or fewer, so a single-product slide never reads "0 of 1 products on
track", and when no product carries a status. A slide with several products
MUST keep the chip even when only one product carries a status. Deck-owned
controls MAY render at the end of the header,
but mode/scope ownership stays outside the article. All colors MUST come from
existing design tokens.

#### Scenario: worst status wins the pill

- **WHEN** the slide has products on track and one blocked product
- **THEN** the header pill shows the blocked treatment

#### Scenario: an at-risk activity raises the pill

- **WHEN** every product is on track and one activity is at risk
- **THEN** the header pill shows the at-risk treatment

#### Scenario: all products on track

- **WHEN** every product with data is on track
- **THEN** the "N of M products on track" chip drops the alert tint

#### Scenario: single-product slide hides the on-track ratio

- **WHEN** a slide covers exactly one product
- **THEN** no "0 of 1 products on track" or other ratio chip is rendered

#### Scenario: several products with one status keep the chip

- **WHEN** a slide covers two products and only one of them carries a status
- **THEN** the on-track chip renders from the available status count

#### Scenario: a blocked risk is the only update

- **WHEN** a slide has a blocked risk and no current or next items
- **THEN** its summary tone is blocked
- **AND** review ordering places it before warning and ordinary empty slides

### Requirement: Priority strip shows all ranked items

The priority strip MUST render one card per item carrying a `priorityRank`,
across all products in the authorized section projection; risks and decisions MUST NOT enter the strip.
On a Lead deck, only the lead's own section items supply ranks, including in
Everyone mode: foreign rows MUST NOT expose private ranks or add priority cards.
Head Product scope MAY aggregate ranked items from its authorized source sections
while preserving each item's original author. Cards order by ascending rank;
ties retain source order. Ranks are personal, so two P1 cards from different
authors in Head Product scope are valid. Each card MUST use a neutral surface
(instead of a status tint), and MUST show the P-badge with only the rank
("P1"), the full item text wrapping without truncation, the author's name on a
separate wrappable line under the text, the product name (omitted on a
single-product slide), and the author's initials badge. At the 180px minimum
card width the priority text MUST NOT be squeezed by the author label and a
long surname MUST wrap. Priority cards MUST occupy equal-width tracks across
rows so a short last row keeps the same card width as the first row.

#### Scenario: Head Product scope contains two P1s from different authors

- **WHEN** two authorized source sections each contribute a rank-1 item to the Product slide
- **THEN** both cards render with their original authors in stable source order
- **AND** each card names its own author on a separate line under the text
- **AND** each rank badge shows only "P1"

#### Scenario: priority cards use a neutral surface

- **WHEN** a slide has a completed product and a blocked product with ranked items
- **THEN** every priority card uses the same neutral background and border
  instead of the at-risk status tint

#### Scenario: Lead Everyone does not disclose foreign priorities

- **WHEN** a Lead switches to Everyone on a shared Product
- **THEN** foreign items may appear as ordinary rows without private rank metadata
- **AND** the priority strip and priority counter still use only the lead's own ranked items

#### Scenario: risks never enter the strip

- **WHEN** a slide has risks and zero ranked items
- **THEN** the priority strip renders nothing

#### Scenario: a short last row keeps the first row card width

- **WHEN** the priority strip has more cards than fit in one row
- **THEN** every card keeps the same width as the cards in the first row

### Requirement: Legend names contributors with their roles

The slide footer MUST render a legend listing each contributor: initials badge in the contributor's assigned color, short name as defined by `user-name-display`, and the persisted `authorRole` suffix. Every current cross-author content row MUST carry a valid `DbRole`; missing roles are invalid input and MUST NOT be represented by a placeholder.

#### Scenario: contributor role is rendered

- **GIVEN** a contributor has persisted role `viewer`
- **WHEN** the contributor legend is rendered
- **THEN** the entry shows the badge, short name, and `viewer` role suffix

#### Scenario: visible legend uses canonical short names

- **GIVEN** a contributor's full name is Ильин Василий Петрович
- **WHEN** the contributor legend is rendered
- **THEN** its visible name label is Ильин В.П.
- **AND** its existing initials, assigned color and persisted role remain unchanged

### Requirement: Header counter labels match their counts

The slide header MUST preserve the numeric current-item, risk, and priority
counts. Risk and priority labels MUST use singular English at exactly one and
plural English at zero or more than one.

#### Scenario: risk and priority counts vary

- **WHEN** a risk or priority counter is zero, one, or greater than one
- **THEN** its number remains unchanged
- **AND** one reads `risk` or `priority`
- **AND** zero and greater counts read `risks` or `priorities`

### Requirement: Slide summaries cover every visible own record

The slide-level counters, readiness, and urgency MUST use the same own-record
scope as the by-product grid. Records parented to an Activity MUST contribute
exactly once just like Product-parented records, while retaining their existing
Activity subsection and Product-or-Shared home. Activity status and risks MUST
NOT change the derived health of a linked Product.

#### Scenario: Activity rows appear in the grid

- **WHEN** an Activity has current work, a risk, a decision, and a ranked item
- **THEN** every row appears in its existing Activity subsection
- **AND** the slide-level counters and readiness include every visible record
  exactly once

#### Scenario: Activity risk is blocked

- **WHEN** a blocked risk is parented to an Activity
- **THEN** the slide summary retains blocked urgency and risk readiness
- **AND** no linked Product's derived health changes because of the Activity risk

### Requirement: Footer legend explains record statuses

The slide footer MUST render a second legend line for record statuses after
the contributor legend. It MUST list the status glyph and status name for every
status tone present on the slide (in progress, done, paused, at risk, blocked,
postponed) using the same glyph shapes as the rows and the product header
status glyphs.

#### Scenario: slide has paused and blocked rows

- **WHEN** a slide renders rows in several statuses
- **THEN** the footer legend shows each status present with its glyph and name
- **AND** it does not list statuses absent from the slide

### Requirement: Single-product slide omits repeated product name

On a slide that titles one product, the product cards MUST NOT visibly repeat that
product name; the slide header already carries it with the worst status of the
slide. The product's own status MUST appear on the card as its glyph with its word,
never as a glyph alone. An activity's linked-products
list MUST omit only the titled product and MUST keep every other linked product
visible. The product stripe and record rows remain unchanged.

#### Scenario: head Product-scope slide

- **WHEN** a Product-scope slide names the product in its header and holds one
  product card with ranked items
- **THEN** the product card omits the repeated product name
- **AND** the card shows the product's own status glyph with its word
- **AND** the priority cards omit the repeated product name
- **AND** the product stripe and record rows remain unchanged

#### Scenario: activity linked to other products keeps them visible

- **WHEN** an activity on a single-product slide is linked to two other
  products
- **THEN** its linked-products line shows both other product names

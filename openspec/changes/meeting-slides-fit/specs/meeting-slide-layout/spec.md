## ADDED Requirements

### Requirement: Sparse columns stay at the top

A column filled less than three quarters of the slide MUST keep its records at the top
at their usual spacing. Plans or decisions that stand alone in a column MUST start at
the top at any fill.

#### Scenario: One risk and one decision

- **WHEN** a product has one risk and one decision
- **THEN** both stand under their headings and neither grows to the height of the slide

### Requirement: A product slide fits the meeting screen

The slide deck of the head, the viewer and the lead MUST render a slide as a scene
with constant proportions whose text and spacing follow the scene width. In
fullscreen at 1440×900 and 1920×1080 a slide MUST fit without vertical or horizontal
scrolling. The report page MUST show the same layout under the strip. The deck MUST
NOT use a smaller text size to fit more records and MUST NOT clip a record's text.
The closing slide that lists the products without records is the one exception to the
no-scrolling rule: it may scroll when the list is long.

#### Scenario: Fullscreen at both meeting sizes

- **GIVEN** a report with short records and with a risk whose text and impact have
  500 characters each
- **WHEN** a reader steps through all slides in fullscreen at 1440×900 and 1920×1080
- **THEN** no product slide with records scrolls
- **AND** every risk and decision shows its complete text

#### Scenario: The report page shows the same slide

- **WHEN** the reader leaves fullscreen
- **THEN** the same records stand in the same columns under the strip

### Requirement: Slides stack on narrow screens

Below 1024 CSS pixels of slide width the deck MUST stack the status, the title, the
counts and the columns in reading order with full-size text. The page MUST NOT
scroll sideways and no text may be clipped.

#### Scenario: Tablet and phone widths

- **WHEN** a slide renders at 390, 640, 768 or 900 CSS pixels
- **THEN** its columns stand one under another
- **AND** nothing scrolls sideways and no text is clipped

### Requirement: The slide header names the product once with whole-product counts

The slide header MUST show the status with its icon and word, the product name once
and the counts of current records, risks and blockers. The counts MUST cover the
whole product on each of its slides and the blocker part MUST be omitted at zero. A
product with several slides MUST show the slide's number within the product. In Leads
scope the header MUST also name the lead once.

#### Scenario: Counts on both slides of a product

- **GIVEN** a product with 15 current records and 8 risks, 3 of them blockers, on two slides
- **WHEN** either slide is shown
- **THEN** the header reads 15 current, 8 risks, 3 of them blockers
- **AND** it shows "1 of 2" or "2 of 2" beside the name

#### Scenario: No blockers

- **WHEN** a product has risks and none of them is a blocker
- **THEN** the header shows the number of risks without a blocker part

### Requirement: Slide columns start with blockers and risks

The slide MUST order its content as blockers and risks, current work, next plans,
decisions, in the document and visually. A blocker or risk MUST show its kind in
words, its author, its text and its impact when there is one. Directions that are
blocked or at risk MUST follow the risks as lines with their name, status and note.

#### Scenario: A product with all kinds of records

- **WHEN** the slide renders
- **THEN** blockers precede risks in the first column
- **AND** P1 and P2 records open the current work column
- **AND** decisions stand under next plans

#### Scenario: A product without risks

- **WHEN** a product has only current work and decisions
- **THEN** two columns share the whole width
- **AND** no risk column, dash or placeholder is shown

### Requirement: Slide records show state, rank and author

Current work MUST show the state by icon and hidden text. A ranked record MUST show
the word `Priority` without a number, and ranked records MUST come first in rank order. The author MUST
follow the text. The slide MUST NOT show priority tiles, stages, legends, empty
columns or dashes; the remaining columns MUST take the free width.

#### Scenario: A co-owner's private rank

- **WHEN** a lead shows records of everyone on a shared product
- **THEN** co-owners' records carry no rank

### Requirement: Long products continue on the next slide without losses

The deck MUST compute the split of a product into slides from its text before
rendering, with the same result on the server, in the browser and on every screen.
All blockers and risks MUST stand on the product's first slide, in more than one
column when needed; if they alone exceed a slide, they MUST continue on the next one.
A list MUST be split only between records, and its continuation MUST be named as such.
Every record of the product MUST appear on its slides exactly once.

#### Scenario: The records of all slides equal the source

- **GIVEN** products with few, many and very long records
- **WHEN** the deck is built
- **THEN** the records of a product's slides are its source records, each exactly once

#### Scenario: Many current records

- **GIVEN** a product with 8 risks and 15 current records
- **WHEN** the deck is built
- **THEN** all risks and the first current records stand on the first slide
- **AND** the second slide opens with "Current work, continued"

#### Scenario: Risks alone exceed a slide

- **WHEN** a product has more risks than one slide holds
- **THEN** the next slide opens with the remaining risks
- **AND** no risk is shortened or missing

#### Scenario: Products without records share one closing slide

- **WHEN** products have no records in the period
- **THEN** they close the deck on one slide that names each of them
- **AND** that slide may scroll when the list is long

#### Scenario: Records that are counted but not submitted yet

- **GIVEN** a slide whose header counts current records or risks and whose section is not submitted
- **WHEN** it renders
- **THEN** it says the records appear once the lead submits the section
- **AND** it does not say there are no records

### Requirement: The strip lists every slide

The deck MUST show a strip with one card per slide for the head, the viewer and the
lead. A card MUST show the product name in full or in two lines, the status with a
distinct icon and the same word as the slide header, and the slide's number out of
all slides. Selecting a card MUST show its slide. The selected card MUST be marked
for assistive technology and kept visible by scrolling only the strip.

#### Scenario: A product with two slides

- **GIVEN** a deck of 8 slides where the second product has two
- **WHEN** the strip renders
- **THEN** the second product has two cards, "2 of 8" and "3 of 8"

#### Scenario: The strip is wider than the page

- **WHEN** the cards do not fit the width
- **THEN** the strip scrolls sideways inside its frame and the page does not
- **AND** the selected card is visible

### Requirement: The show has a bottom bar

In fullscreen the deck MUST hide the strip and show a bar with Previous and Next
buttons, "Slide N of M" and "Exit slide show (Esc)", always visible. The bar MUST NOT
cover the slide. Previous MUST be unavailable on the first slide and Next on the last,
and an unavailable button MUST keep the focus, so the arrow keys go on working. A
change of slide MUST be announced once, on the page and in the show.
The button that starts the show MUST read "Show full screen". Changing the slide MUST
NOT end the show. A sideways swipe over the slide MUST change it by one; a vertical
movement MUST NOT.

#### Scenario: Stepping through the show

- **WHEN** the reader starts the show and at once presses `ArrowRight`
- **THEN** the next slide is shown, the bar reads "Slide 2 of 7" and the show goes on

#### Scenario: Reaching the last slide by the button

- **WHEN** the reader presses Next until the last slide and then `ArrowLeft`
- **THEN** the previous slide is shown

#### Scenario: Changing the slide on the report page

- **WHEN** the reader changes the slide outside the show
- **THEN** the number and the product of the new slide are announced

#### Scenario: Leaving the show

- **WHEN** the reader uses the exit button or presses `Esc`
- **THEN** the report page returns with the same slide selected

#### Scenario: Swiping on a phone

- **WHEN** the reader swipes left over the slide
- **THEN** the next slide is shown
- **AND** scrolling down the slide does not change it

### Requirement: Printing the slides page puts every record on paper

Browser printing from the slides page MUST print the whole deck as a document, whatever
slide is selected. Every record MUST be there exactly once with its author, priority,
status word, impact, mitigation and stage when present. Nothing may be clipped. After
printing the same slide MUST be shown.

#### Scenario: Printing from the second slide

- **GIVEN** the second slide of a product is selected
- **WHEN** the reader prints the page
- **THEN** the records on paper equal the records of the deck, each exactly once
- **AND** names, priorities and stages are readable without color
- **AND** the second slide is still selected afterwards

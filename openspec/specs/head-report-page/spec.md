# head-report-page Specification

## Purpose

Give the head one readable report page: a single product list with a substance
line per product, directions that follow by what they have to say, the week and
its actions named in the header, one card per lead in By lead mode, and the
observer reading the same report without the head's actions.

## Requirements

### Requirement: The report MUST list every product once with its substance

The by-product report MUST show one list headed by the number of products, in severity order: blocked, at
risk, without status, on track. A closed row MUST show the status, the product name as a level-3 heading,
one line of substance and the leads. A blocked status MUST carry an icon and the word in the alarm colour;
other statuses a dot and plain text. More than two leads MUST show as the first two and the number of the
rest, with the full list for screen readers and inside the section. The line MUST be the blocker, else the risk, else the main outcome of
the week; a red or yellow product without a recorded risk MUST say that the reason is not stated. Products
without any record MUST take one list line that names them, marks those of another group and opens on
request; a named product with a section still opens it. The number of product statuses
marked without a risk MUST follow the rule of the dashboard, stand under the list when it is not zero, and the note itself inside the section.

#### Scenario: A product is at risk

- **WHEN** a product has a recorded risk
- **THEN** its closed row shows that risk without opening the section

### Requirement: A status taken from a draft MUST say so in its row

While only submitted sections are shown, a row whose status differs from what submitted sections give MUST
show the drafted status and line together with a note naming the draft and the submitted status. Opening a
product that has no submitted section MUST switch to all sections and open it.

Draft text MUST be quoted in a closed row only where it explains a blocked or at-risk status; any other
drafted row quotes submitted records, or the note alone.

#### Scenario: Only a draft names the product

- **WHEN** the filter shows submitted sections and the product is named by a draft alone
- **THEN** its row says `from a draft`
- **AND** pressing it shows all sections with that product open

### Requirement: Directions MUST follow the products by what they have to say

The list of directions MUST follow the products, headed by their number. A direction with a note or records
MUST take one row with status, name, that note or record and the author, on the columns of the product
rows; an arrow opens its records, and a row without records has none. Directions at risk without any of
these MUST share one line that names them; directions without events MUST share one line. Both MUST open on
request.

#### Scenario: A direction is marked at risk with nothing recorded

- **WHEN** a direction has a red or yellow mark, no note and no records
- **THEN** it is named in the line about a reason not stated

### Requirement: The header MUST name the week and where the report stands

The heading MUST name the week's dates with arrows to the neighbouring weeks. A live report MUST show how
many leads submitted, how many sections are reviewed and, when not zero, how many returns are requested, as a link to the
dashboard block that answers them. A
published report MUST show the publication date, the publisher and how many leads submitted. The week list,
the archived periods and, on a phone, `Slides` MUST sit in a menu. Controls MUST stay disabled until the
page script works.

#### Scenario: The report is published

- **WHEN** the period is published and its publication is known
- **THEN** the header states the date and the name of the publisher

### Requirement: By lead, each lead MUST have one card

The by-lead view MUST show the number of leads with their statuses, then one card per lead with the name as
its heading and that lead's product and direction rows. It MUST NOT add tiles that only scroll to a card.
The direction lists of different leads MUST have different accessible names. A card MUST NOT repeat its
lead's name in the rows. Cards with a blocked product or direction MUST come first, then cards with a
product or direction at risk, then the rest; cards of one rank keep their order. The card heading MUST be
followed by the numbers of blocked and at-risk rows, leaving out a zero. The statuses beside the number of
leads MUST count each lead once, by the worst status of the rows its card shows, directions included, under
the chosen section filter.

#### Scenario: A later lead is blocked

- **WHEN** the second lead has a blocked direction and the first has nothing at risk
- **THEN** the second lead's card comes first and says how many rows are blocked

#### Scenario: A direction alone is blocked

- **WHEN** a lead has a blocked direction and no blocked product
- **THEN** the total counts that lead as one with a blocker

#### Scenario: Two leads report directions

- **WHEN** the by-lead view shows two leads with directions
- **THEN** each direction landmark names its lead

### Requirement: The observer MUST read the same report without the head's actions

The observer's report MUST use the same list, directions and header, with no publish or review controls. On
a live week the section filter stays, set to `Submitted only`, with one adjacent action
`Show drafts`. After activation the label reads `Including drafts` and the action reads `Hide drafts`.

#### Scenario: An observer opens a week

- **WHEN** an observer opens a live week
- **THEN** no publish or review control is offered
- **AND** draft content stays hidden until `Show drafts` is activated

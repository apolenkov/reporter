# report-says-what-happened Specification

## Purpose

Answer "what happened this week?" from the report list itself: collapsed
product rows state their essence, products and directions follow severity and
fold quiet content, the header states readiness in one phrase and names
publication, and headings, tab titles and acknowledgement stay stable for
readers and print.

## Requirements

### Requirement: A collapsed product row states its essence

A collapsed product accordion header MUST render one essence line derived only
from the product's risk and work records. It MUST show the first blocker's
problem text when the product has a blocked risk, otherwise the first risk's
problem text, otherwise the main outcome of the week from the current-week work
records. A calm product with records but no outcome, such as plans, decisions or
put-off work only, MUST say "No outcome this week" (Russian: "Итога за неделю
нет"); a row that already notes a mark without a blocker or risk keeps that note
instead. The escalation description MUST NOT be used as this line. A blocked or
at-risk product without a risk or blocker record MUST say "Reason not stated"
(Russian: "Причина не указана"). Paused and postponed work MUST NOT count as the
outcome of the week. The quoted line MUST NOT repeat in an open section or on
paper, where the record itself is in sight; "Reason not stated" stays.

#### Scenario: A blocked product names its blocker

- **WHEN** a collapsed product has a blocked risk "Release is blocked by the audit"
- **THEN** its header essence line reads "Release is blocked by the audit"

#### Scenario: An at-risk product names its risk

- **WHEN** a collapsed at-risk product has no blocker and one risk "Capacity is short"
- **THEN** its header essence line reads "Capacity is short"

#### Scenario: A calm product names its main outcome

- **WHEN** a collapsed on-track product has current-week work and no risks
- **THEN** its header essence line shows the highest-ranked current-week item text

#### Scenario: Put-off work is no outcome

- **WHEN** the highest-ranked current-week item is paused or postponed
- **THEN** the essence line shows the next item that is neither

#### Scenario: A plan alone is no outcome

- **WHEN** a collapsed on-track product has next-week plans and no current work or risk
- **THEN** its header essence line reads "No outcome this week"

#### Scenario: An open section does not repeat its essence

- **WHEN** the reader opens a product whose essence line quotes a risk
- **THEN** the quoted line leaves the header and the risk stays in its record

#### Scenario: A flagged product without a record explains the gap

- **WHEN** a collapsed blocked or at-risk product has no risk or blocker record
- **AND** an escalation description exists for it
- **THEN** its header essence line reads "Reason not stated"
- **AND** the escalation description is not shown as the reason

### Requirement: Products follow report severity order and fold no-updates products

Products in the report sections MUST render blocked first, then at-risk, then
products without a status, then on-track products, with equal statuses ordered by
name. Products without report content MUST NOT render as individual rows; they
MUST fold into one disclosure line "No updates: N" (Russian: "Без позиций: N"),
followed by "drafts included" or "submitted only", that expands to list them. The section filter MUST NOT change that line: it always
counts the products of the full report.

#### Scenario: Mixed statuses order the product sections

- **WHEN** the report has on-track, no-status, at-risk and blocked products
- **THEN** the product sections appear blocked, at-risk, no status, on track

#### Scenario: No-updates products fold into one line

- **WHEN** three products have no report content and every section is submitted
- **THEN** one disclosure line reads "No updates: 3, submitted only"
- **AND** expanding it lists those three products
- **AND** the line stays the same when only submitted sections are shown

### Requirement: The portfolio overview is a dense table of contents

The Portfolio Overview band MUST be a dense table of contents linking each
content-bearing product (or lead in lead scope) to its section instead of
repeating the section cards' status, leads and counts. Products without detailed
content MUST NOT appear as overview links; the Sections list accounts for them
in its no-updates disclosure. A link MUST tell its status by an icon shape and in
its accessible name, and in visible words from the `sm` breakpoint up, and MUST keep the notes that only the overview can give:
another group's product and what drafts change. The band heading MUST be an `h2`. Its sentence
about the section filter MUST render only when the section filter is shown.

#### Scenario: Content-bearing products are dense links

- **WHEN** a head opens a live report in product scope
- **THEN** the overview lists content-bearing products as compact links
- **AND** the heading is an `h2`
- **AND** selecting a link navigates to that product section

#### Scenario: Overview notes survive the dense layout

- **WHEN** drafts change a product's status and every reporting section belongs to another group
- **THEN** its link shows both notes under the product name
- **AND** its accessible name states the status in words

#### Scenario: Empty products are not repeated in the overview

- **WHEN** a product has no detailed content
- **THEN** it is absent from the overview links
- **AND** the Sections no-updates disclosure accounts for it

#### Scenario: The filter sentence follows the filter

- **WHEN** the report has no section filter
- **THEN** the sentence about the section filter is absent from the overview
- **WHEN** the section filter is shown
- **THEN** the sentence is present

#### Scenario: Nothing to open

- **WHEN** no product or lead has a section to open
- **THEN** the overview is not rendered

### Requirement: Directions follow products with severity order and quiet folding

In product scope the Directions strip MUST render after the product sections.
Direction cards MUST sort by severity blocked, at-risk, no status, on track, then
by activity name and author. Calm directions without records and without a note
MUST fold into one disclosure line "No events: N" (Russian: "Без событий: N").
Summary counters with zero MUST NOT render. A direction without records MUST NOT
render a disclosure button. A disclosure control MUST carry an arrow and its
accessible name MUST start with its visible text.

#### Scenario: Directions render after products in severity order

- **WHEN** the report has products and directions in product scope
- **THEN** the Directions strip follows the product sections
- **AND** blocked and at-risk directions precede on-track directions

#### Scenario: Calm empty directions fold

- **WHEN** two calm directions have no records and no note
- **THEN** one disclosure line reads "No events: 2"
- **AND** expanding it lists those two directions

#### Scenario: Zero counters stay hidden

- **WHEN** a direction has one current item and no other records
- **THEN** its summary names the current count only
- **AND** no zero counter appears
- **AND** its disclosure control exposes an arrow and an accessible name starting with the visible summary

#### Scenario: An empty direction has no button

- **WHEN** a direction has no records
- **THEN** it renders no disclosure button

### Requirement: The report header states readiness in one phrase and names publication

The report header MUST replace the separate lifecycle badge, working banner and
draft/reopened badge with one readiness phrase. A live period MUST read
"Live · 5 of 10 reporters submitted. Data may still change" (Russian: "В работе ·
отправили 5 из 10 лидов. Данные ещё изменятся"). When the report read
model provides approved and reopen-request totals, they MUST follow the ratio inside
that phrase. A
published or archived report MUST keep its lifecycle label and submission ratio
and MUST show who published it and when when the typed publication prop carries a
date; the publisher name is optional. An archived report MUST name its publication
separately from the archive: "Archived · Published Dec 20, Ivanov I.P.".

#### Scenario: Live report shows one readiness phrase

- **WHEN** a viewer opens a live report with 5 of 10 sections submitted
- **THEN** the header shows "Live · 5 of 10 reporters submitted. Data may still change"
- **AND** no separate working banner or draft badge is shown

#### Scenario: Head sees readiness totals

- **WHEN** a head opens a live report whose read model carries approved and reopen-request totals
- **THEN** the header additionally shows "approved N sections" and "reopen requests N"

#### Scenario: Published report names publication

- **WHEN** a published report is rendered with a publication date and publisher name
- **THEN** the header shows the publication date and the publisher name
- **WHEN** the publisher name is absent
- **THEN** the header shows the publication date without a name

#### Scenario: A report outside the history list

- **GIVEN** an archived report while the archive filter is off, or a report older than the listed history
- **WHEN** a head or a viewer opens it by its address
- **THEN** the header still shows its publication date and publisher name

#### Scenario: The deadline published the report

- **WHEN** the auto-publisher closed the report without a person
- **THEN** compiled history carries no publisher name
- **AND** the header shows the publication date alone

### Requirement: Report headings, titles and acknowledgement placement

"Portfolio Overview" MUST be an `h2`. A product section heading MUST be an `h3`
with the section button inside. Report, Trends and History routes MUST keep their
own browser tab titles through the shared organization title template. The
acknowledgement action MUST read "Mark as read" and after activation "Read"
(Russian: "Отметить прочитанным" and "Прочитано") and MUST render after the report
content for every role, never in the header action cluster.

#### Scenario: Headings expose the report structure

- **WHEN** a report renders with portfolio overview and product sections
- **THEN** "Portfolio Overview" is an `h2`
- **AND** each product section is an `h3` containing its disclosure button

#### Scenario: Acknowledgement follows the content

- **WHEN** a head or viewer opens a live report with acknowledgement groups
- **THEN** the "Mark as read" control renders after the report content
- **AND** activating it shows "Read"

#### Scenario: The read mark on an empty live report

- **WHEN** a live report has acknowledgement groups and no content
- **THEN** the control renders after the empty state

#### Scenario: The read mark stays off paper

- **WHEN** the report is printed
- **THEN** neither the control nor the names of those who have read it are printed

### Requirement: One publication day for every reader

The day a report was published MUST be shown on the organization clock in the
report header and in the history of leads, heads and viewers. Compiled history
MUST carry the organization time zone.

#### Scenario: A publication late in the evening

- **GIVEN** the organization keeps Moscow time and a report was published at 22:59 UTC on December 20
- **WHEN** a head, a viewer and a lead read that report or its history card
- **THEN** each of them sees December 21

### Requirement: Report print attributes survive the redesign

The product header button MUST keep `data-print-content="true"`, the product
panel MUST keep `data-print-expand="true"`, and empty product markers MUST keep
`data-print-empty="true"`. A collapsed list MUST still print products and
directions that have records.

#### Scenario: A collapsed report prints its records

- **WHEN** the report is printed while product sections and direction records are collapsed
- **THEN** the product header keeps its print content marker
- **AND** the expandable panel keeps its print expansion marker
- **AND** products and directions with records remain in the printed output

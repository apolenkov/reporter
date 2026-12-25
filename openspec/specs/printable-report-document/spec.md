# printable-report-document Specification

## Purpose

Make report printouts read as standalone documents: the document title and the
printed pages carry the organization name and the week stamped on the
organization clock, and browser printing yields a paper report without app
chrome.

## Requirements

### Requirement: The printed report document titles itself with the organization

The `/print/[reportId]` template MUST render the organization full name from
settings as its document heading. When the organization name is unavailable it
MUST keep the former generic print title. The print template footer MUST NOT
print the full report identifier; Gotenberg page chrome carries the week and
page numbers instead. The print shell MUST use the Onest font already loaded by
the product, with no new font file or package.

#### Scenario: Settings provide the organization name

- **GIVEN** the organization full name is "Platform Engineering"
- **WHEN** the print template renders
- **THEN** the document heading is "Platform Engineering"
- **AND** the footer has no report identifier

#### Scenario: No organization name is available

- **WHEN** the print template renders without an organization name
- **THEN** the document heading keeps the former generic print title

#### Scenario: The print shell keeps the product font

- **WHEN** the print template renders
- **THEN** its shell font family resolves from the loaded Onest variable
- **AND** it does not request Inter or another new font family

### Requirement: The printed report is stamped on the organization clock

The PDF render data MUST carry the organization time zone, and the print
template MUST show its generation moment on that clock with the zone label. The
renderer's own time zone MUST NOT change the text.

#### Scenario: A report is generated around midnight

- **GIVEN** the organization time zone is ahead of UTC
- **WHEN** a report is rendered after the organization's date has changed and before the UTC date has
- **THEN** the footer shows the organization's date and time with the zone label

### Requirement: Browser printing produces a paper report without app chrome

On report pages and the Trends page, browser print media MUST hide navigation,
toolbars, buttons, dialogs, toasts and popups, and MUST NOT paint page or card
backgrounds, gradients or shadows. Collapsed accordion content MUST print
expanded; empty product cards or sections MUST NOT print; cards and table rows
MUST NOT split across pages. Every status MUST remain readable by its word and
a distinct icon in black and white, not by colour alone.

#### Scenario: A reader prints a report page

- **WHEN** a report page with a collapsed product accordion is printed from the
  browser
- **THEN** the navigation, toolbars and action buttons are absent
- **AND** the product accordion content is visible expanded
- **AND** empty product cards are absent
- **AND** page and card backgrounds and shadows are absent
- **AND** cards and table rows avoid page breaks

#### Scenario: No activity of a section has an event

- **WHEN** a report page is printed and none of the activities in its activities
  section has an event
- **THEN** the whole activities section is absent from the paper
- **AND** the section stays on the screen

#### Scenario: A reporter has neither product records nor activity events

- **WHEN** a report grouped by reporter is printed and none of one reporter's
  products has a record and none of their activities has an event
- **THEN** that reporter's section, with its heading, is absent from the paper

#### Scenario: A lead prints their own report

- **WHEN** a lead prints a report with an empty product card and a collapsed one
- **THEN** the empty card is absent
- **AND** the collapsed card prints with its records
- **AND** last, this and next week all print, each under its own heading

#### Scenario: A card without records still says something

- **WHEN** a lead prints a report with a card that has no records but has a note,
  an at-risk or blocked status, or an unexplained status mark
- **THEN** the card prints

#### Scenario: A reader prints Trends

- **WHEN** the Trends page is printed from the browser
- **THEN** the navigation, window toggle and action buttons are absent
- **AND** status badges show their word and a distinct icon in black and white
- **AND** table rows avoid page breaks

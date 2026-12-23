## ADDED Requirements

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

#### Scenario: A reader prints Trends

- **WHEN** the Trends page is printed from the browser
- **THEN** the navigation, window toggle and action buttons are absent
- **AND** status badges show their word and a distinct icon in black and white
- **AND** table rows avoid page breaks

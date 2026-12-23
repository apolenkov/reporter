## ADDED Requirements

### Requirement: Escalation email links to the review queue and each late section

The escalation digest email MUST contain an action button linking to the head dashboard review queue and one section link for every late lead. Both the queue URL and every section URL MUST be built from the same organization base URL and report-id encoding pattern as the deadline reminder email. The HTML part MUST escape every address and name through the existing safe-href and HTML-escape boundary. The plain-text part MUST contain the queue URL and every section URL.

#### Scenario: Head opens the escalation digest

- **WHEN** an escalation digest is rendered for a head with late leads
- **THEN** the HTML contains an "Open the queue" link to the head dashboard and a section link for each late lead
- **AND** the plain-text part contains the same queue and section URLs

#### Scenario: An execution stored before the links is delivered

- **WHEN** a persisted escalation execution carries no queue or section URL
- **THEN** its payload stays valid and the digest is rendered without links

#### Scenario: A hostile address or name reaches the digest

- **WHEN** a late lead name or an address contains HTML-sensitive characters
- **THEN** the rendered HTML escapes it and contains no raw markup

### Requirement: Reminder email buttons use the brand green and stay readable

The action button of both the deadline and escalation reminder emails MUST use the product's brand green from the palette with readable foreground text. The email HTML MUST stay readable at a 390 CSS pixel width and in a dark mail theme, and MUST keep all links in the plain-text part. Interpolated names, addresses and buttons MUST remain escaped.

#### Scenario: A reminder is opened on a phone width

- **WHEN** a reminder email HTML is rendered for a 390 CSS pixel viewport
- **THEN** the layout fits the viewport and the action button keeps the brand green color

#### Scenario: A reminder is opened in a dark mail theme

- **WHEN** the mail client applies a dark color scheme
- **THEN** the email declares a color scheme and provides dark-theme surface and text colors with sufficient contrast

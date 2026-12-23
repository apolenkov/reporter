## ADDED Requirements

### Requirement: Placeholders of the overview, the history and Admin match the loaded page

The placeholder of the lead overview MUST have the title row and the period bar of the loaded page and the same
distance from the site header. The placeholder of the history MUST reserve the summary column. The placeholder
of an Admin table MUST have six columns. Each MUST be announced as a loading status.

#### Scenario: The history finishes loading on a wide screen

- **WHEN** the history replaces its placeholder at 1440 CSS pixels
- **THEN** the cards keep their width, because the summary column was reserved

### Requirement: The menu does not wait for a heavy table

The session, the Admin snapshot, the analytics and the weekly report MUST each be requested separately from
the other queries of the page.

#### Scenario: Analytics answers slowly

- **WHEN** the trends query takes several seconds
- **THEN** the menu and the name of the signed-in user appear without waiting for it

## ADDED Requirements

### Requirement: A loaded report tab names its page

The browser tab title of a loaded report MUST carry the week, the page name of
its route and the organization. The report opened from the current-report entry
(`source=status`), the report of a week (`/reports/[reportId]`) and the head
report (`/head/report/[reportId]`) MUST have different titles for one week.

#### Scenario: The current report and the report of the same week

- **WHEN** a viewer has one tab from the current-report entry and one from the history of that week
- **THEN** the first title names the current report and the second the summary report

### Requirement: Slides name who published the report

For a published report, the slides header of the head and of the viewer MUST show
the publication moment on the organization clock with its zone, and the publisher
name when compiled history carries one. A live or reopened report MUST NOT show a
publication.

#### Scenario: A published report on slides

- **WHEN** a head or viewer opens slides of a published report
- **THEN** the status badge reads "Published" with the date, the time, the zone and the publisher name

#### Scenario: The deadline published the report

- **WHEN** compiled history carries no publisher name
- **THEN** the badge shows the moment alone

### Requirement: View switches stay inside a narrow screen

The head and viewer context bar MUST wrap instead of pushing a control past its
frame. On a phone the Read/Review and Submitted/All switches MUST wrap, so that
no choice sits outside the screen.

#### Scenario: A tablet shows the Report and Slides switch

- **WHEN** the context bar does not fit on one row at 768 CSS pixels
- **THEN** the trailing controls move to the next row inside the bar

#### Scenario: A narrow phone shows both section filters

- **WHEN** a head filters sections at 320 CSS pixels
- **THEN** both "Submitted" and "All" are visible without horizontal scrolling

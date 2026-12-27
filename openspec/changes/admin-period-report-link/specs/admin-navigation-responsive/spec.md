## ADDED Requirements

### Requirement: Admin incomplete period opens its own report

The existing week name (with the date in its accessible label) of an open Admin Periods row with outstanding expected submissions MUST link to the canonical Head report address for that row's exact period ID. The submission counter and its hint MUST remain in the same responsive row. The link MUST be keyboard-accessible and MUST NOT prefetch a report, add a row, change a permission or open the current period in place of the selected one. Scheduled, completed, published, archived and zero-expected-submission rows MUST NOT gain this action.

#### Scenario: Two open weeks have different submission counts

- **WHEN** an administrator reads two incomplete open weeks at phone width
- **THEN** each week name is a link to its own report ID
- **AND** each row retains its own existing submission counter and responsive action cells
- **AND** following the older week's link opens that specific report rather than the current week

#### Scenario: Existing role boundaries stay unchanged

- **WHEN** an administrator opens a linked report
- **THEN** the existing Head report route accepts the administrator under its existing role policy
- **AND** the Admin Periods list stays restricted to the Admin role

## ADDED Requirements

### Requirement: Deadlines use the organization's clock

Every surface that shows a report deadline or a reminder send time MUST show it in
the organization's default time zone with weekday, day, month, time and the name
of the zone. The period dialog MUST take the deadline on the same clock, name the
zone in the field label and submit the UTC moment. The deadline's calendar day on
that clock MUST lie within the period's first and last day.

#### Scenario: The admin's browser is in another zone

- **GIVEN** the organization's zone is Europe/Moscow
- **WHEN** an admin whose browser runs in another zone enters 18:00 on December 25
- **THEN** the submitted moment is 15:00 UTC on December 25
- **AND** the list shows Friday, December 25, 18:00 with the Moscow zone named

#### Scenario: The deadline is past the organization's midnight

- **WHEN** a deadline is 21:30 UTC on December 31 and the organization is in Moscow
- **THEN** every surface shows 00:30 on January 1

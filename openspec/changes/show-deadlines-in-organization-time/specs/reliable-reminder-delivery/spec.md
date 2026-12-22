## ADDED Requirements

### Requirement: Letters name deadlines and periods in the reader's terms

A deadline reminder and an escalation digest MUST write every deadline in the
organization's default time zone with the zone named, and the report period and
the digest day as dates of the letter's language. They MUST NOT contain an ISO
date. A period label of an unknown shape MUST be sent as stored.

#### Scenario: A digest lists a late lead

- **WHEN** a Russian digest is rendered for an organization in Europe/Moscow
- **THEN** the lead's deadline reads as "вс, 19 апр., 18:00 МСК"
- **AND** the period reads as "13–19 апреля 2026"

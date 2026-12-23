## ADDED Requirements

### Requirement: A streak longer than the list explains itself

When the streak is longer than the number of listed periods, the summary rail SHALL say in the same line that archived weeks count too. When the list covers the whole streak, the line SHALL NOT mention the archive.

#### Scenario: Archived weeks are hidden

- **GIVEN** a streak of 5 weeks and 3 listed periods
- **WHEN** the reader opens History
- **THEN** the streak line reads "Submitted 5 weeks in a row. Archived weeks count too."

#### Scenario: The list covers the streak

- **GIVEN** a streak of 2 weeks and 3 listed periods
- **WHEN** the reader opens History
- **THEN** the streak line reads "Submitted 2 weeks in a row."

## MODIFIED Requirements

### Requirement: Report record reads expose a deterministic identity order

The report-section repository methods and their tRPC consumers MUST return each
section's `items`, `risks`, and `decisions` in one durable order.
Explicit item priorities come first in ascending rank.
Within each rank and among unranked records, legacy identities (all versions
except UUIDv7) MUST keep their ascending stableId order before UUIDv7 records.
New records MUST follow in entry order, newest last, by ascending UUIDv7.
The same order MUST apply within each priority and existing presentation
group in the form, report, slides and PDF, independent of physical row order.

#### Scenario: Physical row order differs

- **WHEN** equivalent report records exist in different physical database orders
- **THEN** every report-section read returns the same ordered `items`, `risks`, and `decisions` arrays

#### Scenario: Records have identical user-facing content

- **WHEN** two records in one collection have equal mutable user-facing fields
- **THEN** their unique durable identities still define one total and repeatable order

### Requirement: Durable identity survives record writes

The report-section save and carry-over write paths MUST preserve the existing
durable `stableId` of every continuing item, risk, and decision. A volatile
primary key recreated during a save MUST NOT become the presentation-order
identity.

#### Scenario: Section records are saved and recreated

- **WHEN** a lead saves an existing report section and child rows receive new primary keys
- **THEN** the same logical records retain their `stableId` values and relative read order

#### Scenario: A new record is created

- **WHEN** a lead adds a genuinely new item, risk, or decision
- **THEN** the record receives a UUIDv7 greater than every UUIDv7 in that section, even with a slow clock or after a reload

#### Scenario: Several entries in one millisecond

- **WHEN** ten lines are pasted at once or a client omits new identities
- **THEN** the writer assigns strictly increasing UUIDv7 identities in input order

#### Scenario: A mixed collection continues

- **WHEN** records are carried to another week or a deletion is undone
- **THEN** continuing records retain their identities and return to their positions within the same priority

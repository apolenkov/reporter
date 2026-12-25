## MODIFIED Requirements

### Requirement: Continuation preserves existing row ordering

Continuation and promotion MUST NOT change Overview row ordering, text or workflow status: the Overview keeps rendering the existing collection order, and a linked projection keeps resolving to its source record's stable identity in every lane. Persisting a dragged row position is out of scope and requires its own ordering field.

#### Scenario: Order survives continuation and promotion

- **WHEN** a Current result is continued and the continuation is later promoted
- **THEN** the collection order, the other rows' texts and statuses and the source lineage are unchanged after refetch
- **AND** no ordering field, fractional index or reorder endpoint is written

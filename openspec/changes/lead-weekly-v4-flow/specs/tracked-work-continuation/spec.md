## ADDED Requirements

### Requirement: The Report Overview exposes the continuation command on eligible records

The Report Overview MUST offer the existing continuation command as the item's Continue (arrow-with-plus) control on eligible editable Current records and inside the single-level `···` Details control of `lead-status-overview-actions`, which is where it stays reachable when a narrow layout omits the row icon. Activating either entry MUST keep the Current result unchanged and create or edit the next-period commitment under the same stable lineage through the existing command path, opening the continuation editor for the commitment text; it MUST remain distinct from Move to next week per `record-status-derivation`. Completed records MUST be rejected by command validation, an existing different commitment MUST NOT be replaced silently, and neither entry MUST introduce an Overview-specific mutation or autosave path or reintroduce a Promote control or a continuation drag handle on the Overview. This requirement supersedes the earlier boundary recorded in this specification's Purpose that the Status Overview MUST NOT gain continuation entry points; every command guarantee above and in the existing requirements remains unchanged.

#### Scenario: Continue from the Overview keeps the result

- **WHEN** the lead activates Continue on an editable in-progress Current record and saves commitment text
- **THEN** the Current result stays unchanged and the commitment resolves to the same tracked-work lineage after save and refetch
- **AND** the write used the existing command and canonical draft path

#### Scenario: Continue is reachable from Details when the row icon is omitted

- **GIVEN** a narrow layout omits the row Continue icon for an eligible editable Current record
- **WHEN** the lead opens the record's Details control and activates Continue
- **THEN** the same existing command path runs as for the row icon and the Current result stays unchanged
- **AND** a completed record is still rejected by command validation

#### Scenario: Completed records reject the Overview continuation entry

- **WHEN** Continue is attempted on a completed record whose control is still reachable
- **THEN** command validation rejects the mutation and the record remains completed without a new commitment

#### Scenario: A different existing commitment is not overwritten

- **GIVEN** the lineage already carries commitment N1
- **WHEN** the lead submits N2 through the Overview Continue control
- **THEN** no silent replacement occurs and the existing conflict rule keeps one text active with the displaced text retained in history

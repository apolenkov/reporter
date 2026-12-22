## MODIFIED Requirements

### Requirement: An activity's risks and blockers never change a linked product's health

An activity's risks and blockers MUST NOT change any LINKED product's health. The
`ProjectActivityProduct` link is label-only: an activity's risk/blocker floors
ONLY the activity's own status and MUST NOT alter a linked product's traffic
light, its `worstStatus`, or the product-level unbacked-mark signal
(`buildEscalationsFromReadSections`). Product health continues to derive solely
from product-parented records.

#### Scenario: a blocked activity leaves a linked product on-track

- **GIVEN** an activity linked to a product, the activity owning a blocked-severity risk,
  the product owning no blocker of its own
- **WHEN** both render
- **THEN** the activity's pill is red and the linked product's status stays
  on-track

#### Scenario: activity risks do not inflate the product-level escalation count

- **GIVEN** a product with no unbacked mark and a linked activity that owns a
  blocked-severity risk
- **WHEN** `buildEscalationsFromReadSections` runs
- **THEN** no product-level unbacked-mark signal is emitted for that product on
  account of the activity's blocker

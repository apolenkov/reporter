## ADDED Requirements

### Requirement: At-risk and blocked statuses differ by shape

Blocked and at-risk statuses MUST use distinct shared status icon shapes on
every user-facing screen. Blocked MUST use the shared octagon/stop shape and
at-risk MUST use the shared triangle warning shape, so the status is not conveyed
by colour alone. Any surface that shows a status dot, chip, badge, or choice MUST
use the shared status glyph for the canonical status.

#### Scenario: Blocked and at-risk render on the same screen

- **WHEN** a screen renders both blocked and at-risk statuses
- **THEN** blocked shows the shared octagon shape
- **AND** at-risk shows the shared triangle shape

#### Scenario: A status choice renders in a risk editor

- **WHEN** a risk severity choice renders at-risk or blocked
- **THEN** each choice uses the shared status icon shape for its severity
- **AND** the shape difference remains visible without relying on colour

## MODIFIED Requirements

### Requirement: An activity's status is derived from its own risks and blockers

An activity's traffic-light status MUST be derived from the activity's OWN risks
and blockers, never from SDLC stages (it has none) and never from a linked
product. When the activity owns an at-risk or blocked risk its status MUST be floored to
at least that severity (precedence: blocked > at-risk). Nobody chooses the status
by hand: the surface MUST NOT offer a control that sets or lowers it, and the lead
changes it only by adding, editing or removing a risk. A red or yellow mark that no
risk explains gives no status. The status MUST follow the live draft risks so a
just-created activity risk shows without a save/refetch round-trip.

#### Scenario: a blocked-severity risk forces the activity red

- **GIVEN** an activity that owns one risk with severity `blocked`
- **WHEN** the activity status renders
- **THEN** it shows blocked, and no control lowers it

#### Scenario: an at-risk risk floors the activity to at-risk

- **GIVEN** an activity that owns one risk of severity at-risk and no blocker
- **WHEN** the activity status renders
- **THEN** it shows at least at-risk (yellow), and no control lowers it

#### Scenario: no risk or blocker leaves the manual on-track choice intact

- **GIVEN** an activity with no risks and no blockers
- **WHEN** the lead looks at its status
- **THEN** no control sets it by hand, and submission records it as on track

#### Scenario: an unbacked raise routes through activity-scoped risk creation

- **GIVEN** an activity with a stored red mark and no risks
- **WHEN** the activity status renders
- **THEN** it has no status, and only adding a risk for the activity raises it

#### Scenario: cancelling the prefilled risk entry leaves the pill unchanged

- **GIVEN** an open new risk entry for an activity
- **WHEN** the lead cancels it
- **THEN** the activity keeps its previous status and no risk row is created

#### Scenario: a saved activity risk floors the pill immediately

- **GIVEN** an activity with no risks
- **WHEN** the lead saves a blocked risk for it
- **THEN** the activity shows blocked without a reload

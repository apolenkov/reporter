## MODIFIED Requirements

### Requirement: Publish confirmation expires with eligibility

An open publish confirmation that has not been sent MUST expire when submission eligibility becomes false, and keyboard focus MUST return to the publish control. That control MUST stay focusable while publication is not eligible, MUST expose `aria-disabled="true"` and MUST NOT open the confirmation. Restoring eligibility MUST NOT reopen confirmation without a fresh activation. The existing confirmation guard MUST remain. After the head confirms, the confirmation MUST stay open until the server answers; losing eligibility or a publication by someone else while that request is in flight MUST NOT close it or send a second request. A refusal MUST stay readable until the head closes the confirmation, and Retry MUST be unavailable when nothing is left to publish.

#### Scenario: Submission eligibility is lost and restored

- **GIVEN** a head opened publish confirmation while publication was eligible
- **WHEN** the submitted count removes eligibility and later restores it
- **THEN** confirmation remains closed until a fresh opener activation
- **AND** losing eligibility emits no publish mutation

#### Scenario: Focus returns when eligibility is lost

- **GIVEN** keyboard focus is inside an open publish confirmation that was not sent
- **WHEN** the submitted count removes eligibility
- **THEN** the confirmation closes and the publish control has focus
- **AND** activating that control opens nothing while publication is not eligible

#### Scenario: Eligibility is lost while the request is in flight

- **GIVEN** the head confirmed and the server has not answered
- **WHEN** the submitted count removes eligibility
- **THEN** the confirmation stays open with its pending state until the answer
- **AND** exactly one publish request was sent

#### Scenario: Someone else published before the answer

- **GIVEN** the head confirmed and the server has not answered
- **WHEN** the report becomes published by someone else and the head's request is refused
- **THEN** the confirmation stays open with the reason and an unavailable Retry
- **AND** closing it moves focus to the reopen control

## ADDED Requirements

### Requirement: Sign out works before the page script is ready

The sign-out control SHALL end the session from the first moment it is visible, whether or not the page script
has started.

#### Scenario: Pressed before the script is ready

- **WHEN** a signed-in person presses Sign out while the page script is not ready
- **THEN** the browser posts the sign-out form, the session ends and the sign-in page opens

#### Scenario: Pressed after the script is ready

- **WHEN** a signed-in person presses Sign out twice after the page script is ready
- **THEN** one sign-out request is sent, the control shows progress, and a refusal keeps the person on the page
  with a message

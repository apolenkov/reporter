# calm-interface-feedback Specification

## Purpose

Keep interface feedback at its real urgency: calm notes are announced with the
status role and only destructive outcomes alert, icon controls use the shared
hint instead of native titles, known server refusals appear at their field, and
slide rows do not repeat their text in a hover tooltip.

## Requirements

### Requirement: Calm alerts use the status role

The shared `Alert` MUST render with `role="status"` by default and MUST use
`role="alert"` only for error or refusal feedback, including its destructive
variant. Calm assistant notes and bounded-result notices MUST use the status
role: calm outcomes such as `no_results`, `result_set_too_large` and
`semantic_index_pending` MUST use `role="status"`. Failure states and assistant
refusals MUST keep the alert role: `provider_unavailable` (including its rate
limit), `ai_not_configured`, `provider_response_incomplete`, `resource_limited`
and `invalid_plan` MUST use `role="alert"`.

#### Scenario: An assistant note is announced calmly

- **WHEN** the assistant shows a calm outcome note or a bounded-result notice
- **THEN** the alert region has `role="status"`
- **AND** it does not interrupt as an alert

#### Scenario: Assistant refusals are announced as alerts

- **WHEN** the assistant refuses with provider unavailability, rate limit,
  incomplete provider response, resource limit, missing configuration or
  invalid plan
- **THEN** the alert region has `role="alert"`

#### Scenario: A failure is announced as an alert

- **WHEN** the assistant request fails or the feedback widget cannot confirm a
  save
- **THEN** the alert region has `role="alert"`

### Requirement: Icon controls use the shared hint

The named icon-only controls MUST NOT use a native `title` attribute. They MUST
use the shared `HintTooltip` while keeping their accessible name in
`aria-label`. The hint MUST open on hover and keyboard focus (`:focus-visible`);
a touch tap opens the hint unless the trigger opens its own menu or sheet.
Returning focus after a touch MUST NOT leave the hint open. Changing the hint
text MUST NOT remount the trigger control or drop its focus. A trigger that
opens a menu or sheet MUST still perform its own activation.

#### Scenario: A keyboard user reads an icon hint

- **WHEN** a keyboard user focuses an icon-only control
- **THEN** the shared tooltip shows its text
- **AND** the control keeps its accessible name

#### Scenario: The theme menu and its hint work together

- **WHEN** a keyboard user focuses the theme menu trigger, opens the menu,
  chooses a theme and closes the menu with Escape
- **THEN** the menu opens, changes the theme and returns focus to the trigger
- **AND** the trigger hint does not block any of those steps

#### Scenario: A sheet trigger keeps opening

- **WHEN** a user activates an icon control that is also a sheet trigger
- **THEN** the sheet opens

#### Scenario: A changing hint keeps the trigger focused

- **WHEN** an icon control's hint changes while the control has focus
- **THEN** the control keeps the same DOM node and focus

#### Scenario: A touch close leaves no hint behind

- **WHEN** a touch user closes the mobile navigation menu
- **THEN** focus returns to the menu trigger without opening its hint

### Requirement: Known admin refusals appear at their field

A known server refusal for an admin entity save MUST be shown under the field it
belongs to, with the control marked `aria-invalid` and linked to the error text
through `aria-describedby`. The general error line in the dialog footer MUST stay
as the fallback for refusals that cannot be attributed to one field.

#### Scenario: A duplicate user identity is refused

- **WHEN** the server refuses a user save because the email is already used
- **THEN** the email field is invalid and described by the localized error text
- **AND** the footer does not repeat the same refusal

#### Scenario: An unknown refusal stays in the footer

- **WHEN** the server refuses an admin save with an unrecognized message
- **THEN** the dialog footer shows the refusal text
- **AND** no field is marked invalid by that refusal

### Requirement: Slide rows do not repeat their text in a hover tooltip

A slide row MUST NOT render a hover or focus tooltip repeating its text and
details. The row remains an activatable disclosure that reveals its details on
click or keyboard activation, and Escape collapses it and returns focus to the
row.

#### Scenario: A reader hovers a slide row

- **WHEN** the pointer moves over a slide row
- **THEN** no tooltip repeats the row text or its details

#### Scenario: A reader opens a slide row

- **WHEN** the reader clicks or presses Enter or Space on the row
- **THEN** its details become visible
- **AND** pressing Escape hides them and returns focus to the row

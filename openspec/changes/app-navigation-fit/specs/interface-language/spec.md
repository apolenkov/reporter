## MODIFIED Requirements

### Requirement: The header MUST expose an accessible language switcher that preserves unsaved input

The application header SHALL render a «Русский / English» switcher marked as a
group with an accessible name; below 80 rem the switcher SHALL sit in the header
menu. The accessible name of each choice MUST equal its visible text. Each choice MUST be reachable and operable from
the keyboard and MUST provide a 44 px touch target at a 390 px viewport.
Switching language MUST update the interface and the document `lang` attribute
without losing unsaved input in an open form.

#### Scenario: Switching language with unsaved draft text

- **WHEN** a lead has typed text into a form field without saving and selects the other language in the header or its menu
- **THEN** the visible interface copy switches language
- **AND** the typed text remains in the field unchanged

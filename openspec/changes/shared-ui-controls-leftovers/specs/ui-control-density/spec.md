## ADDED Requirements

### Requirement: Remaining raw buttons use the shared button

Every action button in `apps/web/src` MUST render through the shared `Button`
from `packages/ui`, using the `bare` variant where the surface paints its own
look. Moving a raw `<button>` MUST preserve its role, focus behaviour, disabled
state, and click handlers.

#### Scenario: A shared bare button keeps its surface look

- **WHEN** a dropdown result, verdict control, or log row action renders with
  the shared bare button
- **THEN** it keeps the existing visible styling, focus outline, and click handler
- **AND** no raw `<button>` remains outside `packages/ui`

### Requirement: Occupied-week placement confirms in the shared dialog

The overview placement confirmation MUST use the shared confirmation dialog
instead of private modal markup. Initial focus MUST land on the safe Cancel
action, Escape MUST cancel, and focus MUST return to the opening control.

#### Scenario: A lead dismisses occupied-week placement

- **WHEN** the occupied-week confirmation opens and the lead presses Escape
- **THEN** the week placement does not change
- **AND** focus returns to the control that opened the confirmation

### Requirement: Status hints use one accessible tooltip

Important information MUST NOT live only in a native `title` outside
`features/report-pages`: it MUST be visible text or the shared tooltip, which
opens on hover, keyboard focus and touch. A `title` MAY repeat the name of an
icon-only control or the full text of a cut label. A lock badge MUST keep its
role and name and MUST NOT be announced twice.

#### Scenario: A keyboard user reads a status hint

- **WHEN** a user focuses a status mark with the shared tooltip
- **THEN** the hint becomes visible without a pointer
- **AND** the element remains reachable by keyboard

#### Scenario: A touch user opens a hint

- **WHEN** a user taps a `HintTooltip` or `ReasonTooltip` trigger
- **THEN** the tooltip opens without a pointer hover
- **AND** opening works for both regular hints and reasons of aria-disabled controls

#### Scenario: A hint does not block a link

- **WHEN** a user taps or clicks a date on a history card that is one link
- **THEN** the report opens
- **AND** the exact date is visible text next to the relative one, without a tooltip inside the link

#### Scenario: A hint loses its content

- **WHEN** the text fits again or the control is no longer blocked
- **THEN** the tooltip closes and does not reopen by itself later

#### Scenario: A lock badge opens once

- **WHEN** a lock badge receives focus or touch
- **THEN** its role and accessible name stay unchanged
- **AND** its tooltip opens without a second duplicate description for the screen reader

### Requirement: A hint for cut text appears only while the text is cut

The trigger MUST stay out of the tab order and show no tooltip while its text
fits. Once the text is cut in either direction, the trigger MUST become focusable
and open the full text on hover, keyboard focus and touch. Text hidden by a
breakpoint is not cut and MUST stay available to assistive technology.

#### Scenario: A clipped-only hint fits

- **WHEN** a clipped-only hint trigger renders with its text fitting inside the box
- **THEN** the trigger is not added to the tab order
- **AND** focus or click does not show the tooltip

#### Scenario: A clipped-only hint overflows

- **WHEN** the trigger text overflows horizontally or vertically and a resize reports the new box
- **THEN** the trigger becomes focusable
- **AND** hover, keyboard focus, and touch open the full text

#### Scenario: A responsive hidden department stays readable

- **WHEN** the navigation identity is below the `xl` breakpoint
- **THEN** the hidden department remains in the accessibility tree as `sr-only` text
- **AND** it is not clipped-only hidden from assistive technology

### Requirement: Repeated status pills use the shared badge

Repeated status pill markup MUST use the shared `Badge` from `packages/ui`. A
missing tone MUST be added to `Badge` rather than recreated locally, and the
visible appearance MUST remain unchanged.

#### Scenario: A status pill renders through the shared badge

- **WHEN** a dashboard, report, review, or admin status pill renders
- **THEN** it uses the shared `Badge` with the appropriate tone
- **AND** its former size, radius, and colour remain unchanged

### Requirement: Accessible names begin with the visible label

Every button and link with visible text in `apps/web/src` MUST have an
accessible name that starts with that visible text, in both Russian and English.
When a control's visible label changes for a pending or copied state, the
accessible name MUST follow the new visible label. Additional context MAY follow
the visible label after it.

#### Scenario: A control shows a transient pending label

- **WHEN** a save, retry, revoke, copy, or approval control shows its pending or
  copied visible label
- **THEN** its accessible name starts with that current visible label

#### Scenario: A row control repeats across records

- **WHEN** a repeated edit, restore, add, or detail control renders in a row
- **THEN** its accessible name starts with the visible action label
- **AND** the record or row context follows that label

#### Scenario: A composite control contains a value

- **WHEN** a button renders an item title, discussion count, stage chip,
  period label, or status unit name as its visible text
- **THEN** its accessible name starts with that visible value

### Requirement: Low-height dialogs keep their actions visible

Every dialog that does not use the shared dialog body MUST bound its surface to
the dynamic viewport, scroll its content, and pin its action footer. On
320×568 and 844×390 viewports the Cancel and Submit actions MUST stay visible
while the body scrolls.

#### Scenario: A tall form opens on a short screen

- **WHEN** a custom-surface dialog opens at 320×568 or 844×390
- **THEN** the dialog surface does not exceed the viewport
- **AND** the footer actions remain visible while the content scrolls

### Requirement: Period and request-changes dialogs guard unsaved input

The new-period and request-changes dialogs MUST ask before Escape, a backdrop
click, or Cancel drops input that differs from the values they opened with.
Choosing to keep editing MUST leave every value in place; choosing to discard
MUST close the dialog. Unchanged input MUST close without a question, and an
in-flight save MUST ignore dismissal. The form discard guard MUST live in shared
UI so dialogs outside Admin can use it.

#### Scenario: A lead types a request-changes reason and cancels

- **WHEN** the lead has typed a reason and presses Escape, clicks the backdrop,
  or activates Cancel
- **THEN** the dialog asks whether to discard the changes
- **AND** keeping editing preserves the reason

#### Scenario: A dialog with unchanged values closes

- **WHEN** the user dismisses a period or request-changes dialog without
  changing any value
- **THEN** the dialog closes without a discard question

### Requirement: Phone fields keep readable text and touch height

Every editable text-entry, search, date/time, select, and multiline field on a
phone MUST have at least a 44px height and 16px text. Shared `Input`, `Select`,
`Textarea`, and `GrowingTextarea` controls MUST carry that base styling, and
local overrides MUST NOT reduce it.

#### Scenario: A phone user edits an inline field

- **WHEN** an overview entry, timeline entry, search box, or record panel
  renders on a phone
- **THEN** its text field uses 16px text and at least a 44px height
- **AND** the field does not override the shared phone text size with a smaller
  fixed size

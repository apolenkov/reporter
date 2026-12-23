## MODIFIED Requirements

### Requirement: Hand-rolled confirmation dialogs MUST share one focus-trap/restore primitive

The shared `ConfirmationDialog` and `ConfirmDeleteDialog` surfaces MUST
delegate modal focus containment, focus lifecycle, Escape dismissal, backdrop
dismissal, portal mounting, and background isolation to one audited dialog
primitive. Applications MAY supply typed initial-focus and restore-focus
targets to that primitive, but MUST NOT reproduce modal semantics with
application-owned document listeners or focusable-element traversal.

Feature windows with a form SHALL use the shared `FormDialog`
(`apps/web/src/shared/ui/dialogs/form-dialog.tsx`), which composes the same
primitive, instead of re-implementing Escape handling, Tab trapping, scroll
lock or focus restore. This governs the item, risk and decision editors, the
pause-reason, period, reopen-request and request-changes windows. Escape, the
backdrop, the close control and Cancel MUST converge on one close path. That
path MUST ask before it drops changed input and MUST do nothing while a save is
in flight. The title and the actions MUST stay in place while the fields scroll;
when large text or a short screen leaves the fields no room, the whole window
MUST scroll.

Shared confirmation dialogs MUST preserve their existing product contract:
Cancel receives initial focus for destructive confirmation, confirm and cancel
actions are disabled while pending, pending dialogs reject Escape and backdrop
dismissal, and close returns focus to the trigger.

#### Scenario: Shift+Tab does not escape ConfirmDeleteDialog

- **WHEN** ConfirmDeleteDialog is open and focus is on its first focusable
  control
- **AND** the user presses Shift+Tab
- **THEN** focus wraps to the dialog's last focusable control
- **AND** focus does not land on any element behind the backdrop

#### Scenario: Pending shared confirmation cannot be dismissed or repeated

- **WHEN** a shared confirmation dialog is open with an action pending
- **THEN** Escape and backdrop interaction do not close the dialog
- **AND** confirm and cancel controls cannot invoke either action again

#### Scenario: Shared confirmation restores focus after close

- **WHEN** a shared confirmation dialog closes by Cancel, Escape, backdrop
  interaction, or successful completion
- **THEN** focus returns to the control that opened the dialog

#### Scenario: UsersTab's delete modal closes on Escape and on backdrop click

- **WHEN** UsersTab's delete-confirmation modal is open
- **THEN** pressing Escape closes it and returns focus to the row's delete
  trigger
- **AND** clicking the backdrop also closes it and returns focus to the
  same trigger

#### Scenario: FillFromConfirmDialog closes on Escape and on backdrop click

- **WHEN** FillFromConfirmDialog is open
- **THEN** pressing Escape calls `onCancel` and returns focus to the
  trigger that opened it
- **AND** clicking the backdrop also calls `onCancel` and returns focus to
  the same trigger

#### Scenario: PauseReasonDialog traps Tab and restores focus on close

- **WHEN** PauseReasonDialog is open and focus is on its last focusable
  control
- **AND** the user presses Tab
- **THEN** focus wraps to the dialog's first focusable control, not to any
  element behind the backdrop

#### Scenario: PauseReasonDialog closes on Escape and on backdrop click

- **WHEN** PauseReasonDialog is open and its reason is unchanged
- **THEN** pressing Escape closes it and returns focus to the control that
  opened it
- **AND** clicking the backdrop also closes it and returns focus to the
  same trigger

#### Scenario: A form window is about to drop changed input

- **GIVEN** the user changed a field in a form window
- **WHEN** the user presses Escape, presses the backdrop, or chooses Cancel or Close
- **THEN** the window asks whether to discard the changes
- **AND** choosing to keep editing leaves every typed value in place

#### Scenario: A row disappears while its window is open

- **GIVEN** a window was opened from a row of a list
- **WHEN** the action of the window removes that row and the window closes
- **THEN** focus lands on the list, not on the page body

### Requirement: Nested dialogs MUST give keyboard ownership to the active surface

Every modal window MUST use the shared Dialog or Sheet, which give Escape and
Tab to the top window only. Nested windows MUST close one level per Escape, and the
page MUST stay locked until the last one closes. The web `useDialogFocus` hook
serves non-modal popups: it MUST handle Escape and focus return, MUST NOT trap
Tab, and MUST ignore a keyboard event owned by a modal window its trigger is not
in or already handled elsewhere. When one window replaces another, focus MUST
stay in the new one, and closing it MUST return focus to the control that opened
the first, or to the caller's container when that control is gone.

#### Scenario: Users group confirmation owns the first Escape

- **GIVEN** an administrator has changed a user's group and other form fields
- **AND** the group-change confirmation is open above the edit dialog
- **WHEN** the administrator presses Escape
- **THEN** only the confirmation closes
- **AND** the edit dialog retains its changed group and other draft fields
- **AND** no save mutation is sent
- **WHEN** the administrator presses Escape again
- **THEN** the edit dialog closes

#### Scenario: Tab remains in the nested confirmation

- **GIVEN** the Users group-change confirmation is open above the edit dialog
- **WHEN** the administrator navigates forward across the confirmation actions
- **THEN** focus stays within the confirmation
- **AND** the lower edit dialog focus trap does not move focus into its fields

#### Scenario: Nested shared-hook dialogs close one level at a time

- **GIVEN** two dialog surfaces are open with focus in the inner one
- **WHEN** the user presses Escape
- **THEN** only the inner surface closes
- **AND** a second Escape closes the outer surface

#### Scenario: An already handled Escape is ignored

- **GIVEN** an earlier keyboard owner prevented the Escape event's default
- **WHEN** the event reaches `useDialogFocus`
- **THEN** the shared hook does not invoke its close callback

#### Scenario: A notice lies over an open form

- **GIVEN** a form window with changed input and an error notice above it
- **WHEN** the user closes the notice
- **THEN** only the notice closes
- **AND** the form keeps its input and does not ask to discard it

#### Scenario: Save and add another replaces the editor

- **GIVEN** an editor was opened from a page control
- **WHEN** the user saves and adds another record
- **THEN** focus is in the first field of the new editor
- **AND** closing it returns focus to that page control

#### Scenario: A delete question takes the place of the editor

- **GIVEN** a record editor was opened from a slide row
- **WHEN** the user chooses Delete and then cancels the question
- **THEN** focus returns to that row
- **AND** when the deletion is confirmed instead, focus lands on the slide deck

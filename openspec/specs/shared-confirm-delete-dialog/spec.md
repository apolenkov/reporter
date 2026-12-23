# shared-confirm-delete-dialog Specification

## Purpose

Defines how the shared confirm-delete dialog confirms once while the host reports pending, keeps keyboard focus inside the panel, describes the consequence to assistive technology and restores focus only to a connected opener.

## Requirements

### Requirement: Confirm is one-shot while the host reports pending

For a host that passes `isPending`, the dialog MUST invoke `onConfirm` at most once
between opening (or the end of a pending phase) and the next pending phase, even if
the confirm action is activated again before the host re-renders with
`isPending=true`. The lock MUST release when the dialog closes or when a pending
phase ends with the dialog still open. Hosts that do not pass `isPending` MUST keep
their current behaviour.

#### Scenario: two rapid activations confirm once

- **WHEN** the confirm button is clicked twice, or Enter is pressed twice on it, before the host reports pending
- **THEN** `onConfirm` is invoked once

#### Scenario: a failed delete can be retried

- **WHEN** the host reports pending and then not pending with the dialog still open
- **THEN** the next confirm activation invokes `onConfirm` again

### Requirement: Pending keeps keyboard focus inside the dialog

While `isPending` is true the dialog MUST keep focus inside; when the focused action
becomes disabled, focus MUST move to the dialog panel and Tab and Shift+Tab MUST stay
on it. Opening already pending MUST NOT focus the destructive action.

#### Scenario: focused Cancel becomes disabled

- **WHEN** Cancel holds focus and the host switches to pending
- **THEN** the dialog panel holds focus
- **AND** Tab and Shift+Tab leave focus on the panel

### Requirement: Risk context is part of the accessible description

The `alertdialog` accessible description MUST read the preview, then the subtitle,
the consequence and the reversibility note when each is present and shown, and every
referenced id MUST resolve and be unique across mounted dialogs.

#### Scenario: full risk context

- **WHEN** a dialog shows preview, subtitle, consequence and an irreversible action
- **THEN** its accessible description is "preview subtitle consequence This action cannot be undone."

#### Scenario: reversibility hidden

- **WHEN** `showReversibility` is false
- **THEN** the description omits the reversibility note

### Requirement: Focus restore skips a disconnected explicit target

On close, the dialog MUST restore focus to the explicit trigger node only while it is
connected to the document. When it is disconnected and the previously focused element
is still connected, focus MUST return to that element. When both are gone the
destination is NOT specified by this change (policy deferred to Root with the public
removed-opener evidence); this change MUST NOT invent a fallback for that case.

#### Scenario: stale explicit trigger with a connected previous element

- **WHEN** the explicit trigger node is disconnected and the element focused when the dialog opened is still connected at close
- **THEN** focus returns to that previously focused element

#### Scenario: both targets gone

- **WHEN** the explicit trigger and the previously focused element are both disconnected at close
- **THEN** the destination is deferred and no requirement is placed on it here

### Requirement: A shared confirmation reports the outcome of its action

This contract covers the confirmations that publish or reopen a period, archive a
period, revoke one submission, revoke all submissions, revoke from the lead form
and deactivate a user. Every other host of the shared dialogs keeps its current
closing and error behavior, including the users delete confirmation governed by
`admin-dialog-focus-management`. A covered confirmation MUST stay open from the
confirmation until the server answers. While the request is in flight it MUST
show a pending label, reject every dismissal path and accept no second
confirmation. On success it MUST close. On failure it MUST stay open, show the
reason in an alert inside the dialog, rename the confirm action to Retry and make
Cancel available; the same failure MUST NOT also appear as a toast. When the
request is paused because the browser is offline, the dialog MUST say in a polite
status that there is no connection, that the action will run when it returns and
that it can no longer be cancelled in the dialog.

#### Scenario: The request succeeds

- **WHEN** the host reports pending and then success
- **THEN** the dialog was visible with its pending label until success
- **AND** it closes and focus follows the existing restore rules

#### Scenario: The request fails and is retried

- **WHEN** the request fails
- **THEN** the dialog shows the reason and a Retry action
- **AND** activating Retry sends the request once more and clears the shown reason

#### Scenario: A failed action is abandoned

- **WHEN** the user cancels after a failure and opens the confirmation again
- **THEN** the previous reason is not shown

#### Scenario: The browser is offline

- **GIVEN** the browser is offline
- **WHEN** the user confirms
- **THEN** the dialog stays open with the waiting-for-connection status
- **AND** that status says that the action can no longer be cancelled there
- **AND** when the connection returns the request is sent once and the status disappears

### Requirement: Overview deletion uses the shared delete dialog

Deleting an item, a next step, a risk or a decision from the Report Overview MUST
ask in the shared delete dialog, with the record text as its preview and the
destructive tone on the confirm action. Cancel MUST have initial focus, and
cancelling MUST return focus to the Delete control that opened the dialog. A
record from a published report MUST stay non-deletable and MUST NOT open it.

#### Scenario: A lead deletes an item

- **WHEN** the lead activates Delete on an editable item and confirms
- **THEN** the item is removed once through the canonical draft path

#### Scenario: A lead cancels the deletion

- **WHEN** the lead cancels the dialog
- **THEN** the record is unchanged and focus is on its Delete control

#### Scenario: The record was published

- **WHEN** a carried record comes from a published report
- **THEN** its Delete control is unavailable with the reason and no dialog opens

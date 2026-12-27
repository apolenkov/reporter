# returned-section-notice Specification

## Purpose

Make a returned section visible the moment it exists: the lead's navigation
marks it with an icon, count and word, the report page shows the return reason
without expanding, the head's request-changes copy names where the lead sees
the note, and offline review and reopen decisions explain that they wait for
the connection.

## Requirements

### Requirement: Lead navigation marks a returned report section

The navigation of a signed-in lead MUST mark the Report item when the lead's section in the open period is a draft with a pending `changes_requested` verdict on the latest reviewed version. The mark MUST combine a decorative icon, the returned count derived from the existing active-section query and a word available to a screen reader; it MUST NOT rely on color alone. The mark MUST disappear when the section is submitted again, the verdict is removed or a later verdict replaces it. The navigation MUST read the mark from a typed prop and MUST NOT add a server procedure or change access rules.

#### Scenario: The section is returned for changes

- **WHEN** the lead opens any page while their active section has a current `changes_requested` verdict with a reason
- **THEN** the Report item in the desktop and mobile navigation shows the mark with its icon, count and accessible word

#### Scenario: A first correction keeps the return in view

- **WHEN** the lead saves one or more corrections and the draft version advances beyond the reviewed version
- **THEN** the return reason stays above the editor and the Report mark remains visible
- **AND** the first input keeps its position when the save finishes

#### Scenario: Submission is revoked without a new verdict

- **GIVEN** a lead corrected a returned section and submitted it again
- **WHEN** the head revokes the submission or approves a reopen request without a new verdict
- **THEN** the draft MUST show neither the previous reason nor the navigation mark
- **AND** reopening a published week MUST also clear prior notices on resubmitted sections, leave never-returned sections unmarked and preserve pending returns on unsubmitted drafts
- **AND** a new request for changes on the draft makes its own reason and mark visible

#### Scenario: A change request predates the first submission

- **GIVEN** a reviewer requested changes on a draft before its first submission
- **WHEN** the lead submits the section and the published week is reopened
- **THEN** the old reason and mark stay hidden even though no submission was previously revoked
- **AND** a section with no return history acquires no returned flag

#### Scenario: A verdict is removed or replaced

- **WHEN** the return verdict disappears or a newer review approves the section
- **THEN** neither the old reason nor its navigation mark is shown

#### Scenario: The section is submitted again

- **WHEN** the lead submits the returned section again and the verdict is no longer current
- **THEN** the mark is absent from the Report item and the reason is no longer shown

### Requirement: The lead sees the return reason without expanding

On the lead's report page, the pending return reason for the latest reviewed version of the draft MUST be visible without opening any disclosure or dialog. When the returned section carries reviewer notes on records, a link beside the reason MUST lead to the first note: it MUST move focus to that record and open its existing discussion. A section without record notes MUST show the reason without a broken link.

#### Scenario: A returned section has a record note

- **WHEN** the lead opens the returned section with a reason and a record note
- **THEN** the reason is visible on the page and the link beside it opens the note's record discussion

#### Scenario: A returned section has only a reason

- **WHEN** the lead opens the returned section with a reason and no record notes
- **THEN** the reason is visible and no note link is rendered

### Requirement: Head request-changes copy names where the lead sees the note

The request-changes reason hint in the head's dialog MUST state that the lead sees the note in the report. It MUST NOT promise a letter or a notification, and MUST NOT claim that opening the report is the only way the lead learns about the note: the organization may send the reason by mail.

#### Scenario: Head opens the request-changes dialog

- **WHEN** the request-changes dialog is shown in either interface language
- **THEN** its hint says the lead will see the note in the report and promises no letter

### Requirement: Offline review and reopen decisions explain waiting for the connection

Without a connection, the Approve verdict action and the reopen response decision controls MUST explain that the action waits for the connection. They MUST use the existing online signal and the existing offline wording. The pending control MUST name the waiting state, and a live status region MUST carry the explanation.

#### Scenario: Head approves while offline

- **WHEN** the head activates Approve while the browser reports no connection
- **THEN** the pending control says it waits for the connection and the status explains that the action runs when the connection returns

#### Scenario: Head responds to a reopen request while offline

- **WHEN** the head chooses Approve or Reject in the reopen response form while the browser reports no connection
- **THEN** the pending decision says it waits for the connection and the status explains that the action runs when the connection returns

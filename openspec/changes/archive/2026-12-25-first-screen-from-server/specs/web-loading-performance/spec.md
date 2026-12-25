## ADDED Requirements

### Requirement: Heavy off-screen surfaces load on demand

The web app MUST load surfaces that are absent from the first screen — editing
dialogs, the report assistant and the feedback widget — on demand through
`next/dynamic`, so they do not join the initial route weight. The lead form
dialogs chunk MUST NOT be requested when the page mounts. It is requested by a
pointer or focus on an add trigger, by clicking a trigger, or when another
dialog state opens. The last handled Add risk, Decision and risk prefill
signals MUST be kept outside the lazy dialog module, so a click made while the
chunk is still loading opens the dialog once the chunk arrives. Their trigger
or existing loading placeholder MUST remain in place while their chunk loads.

#### Scenario: An overview screen opens without dialogs or the assistant panel

- **WHEN** a reader opens a report entry screen in its default overview mode
- **THEN** the lead form dialog chunk is not requested during page load
- **AND** the dialogs, report assistant and feedback widget chunks are not part
  of the initial route JavaScript
- **AND** opening a dialog, the assistant or the feedback surface (by press or
  hover for add triggers) loads its chunk and works as before

#### Scenario: A lead clicks Add risk or Decision before the dialog chunk loads

- **WHEN** a lead clicks Add risk or Decision in Slides while the dialog chunk
  is still loading
- **THEN** the click signal is remembered outside the lazy dialog module
- **AND** the dialog opens as soon as the chunk finishes loading

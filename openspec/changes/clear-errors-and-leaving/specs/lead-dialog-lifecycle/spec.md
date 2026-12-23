## ADDED Requirements

### Requirement: Leaving a page with unsaved editor input asks in the shared dialog

When an inline or overview editor holds unsaved input, following a same-tab link that would lose that input MUST open
the shared confirmation dialog that states the unsaved changes will be lost, with actions to leave without saving or
stay. Input that survives a move inside the app (the record, risk, decision and plan composers, whose input the
overview input provider retains) is not lost by an app link, so such a link MUST navigate without asking; an external
link from the same composer MUST still ask. Input held only by the editor (Activity weekly fields) MUST ask for app
and external links alike. Confirming MUST continue to an app address through client navigation without reloading the
page, and to an external address through the browser's location navigation. The open editor, the retained overview input provider and autosave MUST share
one unload permission so the browser's unload warning does not appear a second time after confirming, and the
permission MUST reset when no navigation took place. Input retained by the overview provider across pages MUST NOT
be lost by an app link. Cancelling MUST keep the page and the typed input. Closing or reloading the tab
MUST keep the browser's unload warning. Links that download, open a new tab, use a modifier or middle button, or
point to an anchor of the same page MUST NOT open the dialog. The browser's `window.confirm` MUST NOT be used.

#### Scenario: A link is followed with an open dirty editor that would lose its input

- **WHEN** the user activates a same-tab link while an editor has unsaved input that the link would lose
- **THEN** navigation is held and a confirmation dialog explains that unsaved changes will be lost
- **AND** Stay keeps the page and the input, while Leave without saving opens the link target

#### Scenario: An app link is followed with retained input

- **WHEN** the user activates an app link while a composer whose input is retained is dirty
- **THEN** the app navigates without a confirmation dialog
- **AND** the input remains available when the composer is shown again

#### Scenario: An app link is confirmed

- **WHEN** the user confirms leaving for an address of the same application
- **THEN** the app navigates with client routing and the page is not reloaded

#### Scenario: An external link is confirmed

- **WHEN** the user confirms leaving for an external address
- **THEN** the browser navigates with location.assign
- **AND** no second browser unload prompt appears from the editor, the provider or autosave

#### Scenario: The navigation does not happen

- **WHEN** the confirmed navigation does not take place
- **THEN** the unload permission is reset and the next unload warning still asks the user

#### Scenario: The tab is closed with an open dirty editor

- **WHEN** the user closes the tab while the editor is dirty
- **THEN** the browser unload warning still asks before leaving

#### Scenario: A download, new-tab, modified or same-page anchor link is clicked

- **WHEN** a dirty editor is open and the clicked link downloads, targets a new tab, uses Ctrl/Cmd/Shift/middle
  button, or points to an anchor of the same page
- **THEN** the confirmation dialog does not open

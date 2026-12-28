## ADDED Requirements

### Requirement: The signed-in menu identifies the web build

The common account menu MUST show the first eight commit digits and build time in Moscow
time on every signed-in page without changing the header's height. The web build MUST
capture those values once, without looking up version information at request time or
using the reader's clock. A local checkout with staged, unstaged or untracked changes
MUST identify those changes without displaying file names.

#### Scenario: A local build contains edits

- **WHEN** a signed-in reader opens the menu on desktop or mobile
- **THEN** the menu shows the short revision, date, time marked MSK and a local changes note
- **AND** the sign-in page reveals no local changes, branch, path or author information

#### Scenario: The release image has no checkout

- **GIVEN** the image build supplies a commit SHA as the existing application version
- **WHEN** the reader opens the menu
- **THEN** that revision and the fixed build time appear without a local changes note

#### Scenario: No reliable revision exists

- **WHEN** neither the checkout nor a source-only release supplies a valid revision
- **THEN** the menu explicitly states that the build is unknown and the sign-in page omits the revision

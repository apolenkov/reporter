## ADDED Requirements

### Requirement: One catalogue identity survives conversion

A report object MUST retain its identifier, explicit group, leads, archive flag and weekly contributions. A record MUST have one parent. The conversion MUST abort on conflicting identities. Published snapshots and their scopes MUST remain unchanged.

#### Scenario: One catalogue replaces the two admin tabs

- **WHEN** an administrator follows an older activity link
- **THEN** the object catalogue opens and lists each object once, including objects with no reporter
- **AND** the previous tab is absent from both navigation menus

#### Scenario: Rename an object with several reporters

- **WHEN** the administrator edits the name of a shared object
- **THEN** all assigned reporters remain visible and the edit preserves their assignments and draft statuses
- **AND** a stale edit changes nothing

#### Scenario: Restore a catalogue snapshot

- **WHEN** an administrator restores an object with zero or several reporters
- **THEN** the snapshot retains every assigned reporter and rejects duplicate or unknown identifiers
- **AND** an older single-reporter row cannot silently replace several existing assignments

#### Scenario: Two reporters share an object

- **GIVEN** two sections for one week with distinct authors reporting the same object
- **WHEN** the database converts both sections
- **THEN** both contributions retain their titles, notes, nullable signals and records
- **AND** the object counts once within the reader's visible scope

#### Scenario: A group is absent

- **WHEN** an object lacks an explicit group
- **THEN** no reader gains group access through the assigned lead

#### Scenario: Keep assignments and display links

- **WHEN** the catalogue is converted
- **THEN** each lead link has a creation time, using its recorded time or the conversion time for a previously undated link
- **AND** group membership needs no separate assignment timestamp
- **AND** display links retain their direction, reject self-links and have the same deletion rule at both ends

### Requirement: Assignments determine stage coverage

Each object MUST support zero or more required stages. A stage assignee MUST NOT gain authority over another stage or another reporter's section.

#### Scenario: A stage is added

- **WHEN** an administrator assigns a stage to an object previously reported without stages
- **THEN** the assigned reporter must cover that stage
- **AND** earlier records keep their original stage lists and object identity

#### Scenario: The last required stage is removed

- **GIVEN** an active object whose assigned leads opened their drafts while stages were required
- **WHEN** the administrator removes the last stage
- **THEN** each explicit lead's editable draft missing the weekly object gains a blank status and advances one version
- **AND** existing marks, submitted work and closed weeks remain intact
- **AND** a former stage assignee without a lead assignment gains no weekly object

#### Scenario: A lead saved a draft while a stage was required

- **GIVEN** an explicit lead saved a stage answer and its derived project status in an editable draft
- **WHEN** the last required stage is removed
- **THEN** the weekly status is blank and the draft version advances once
- **AND** the title and note remain intact
- **AND** an explicit weekly mark without a saved stage answer is left unchanged

### Requirement: Administrators explicitly select required stages

One catalogue MUST retain edit, archive, restore, lead and group controls. Each stage MUST have a checkbox. Saving a stage requires an eligible assignee. Choosing a person MUST NOT enable an unchecked stage. Pending choices MUST survive an open editor, a failed save and reopening a collapsed object. Conflicts MUST show the current assignee and offer an explicit retry. The "No stages" filter MUST match only objects with zero required stages.

#### Scenario: A saved catalogue link filters by stage count

- **GIVEN** one object has no stages and a second has one required stage
- **WHEN** the administrator opens a saved link with `productsUnassigned=unassigned`
- **THEN** a saved stage filter or stage sort shows loading until counts arrive, or an error if unavailable
- **AND** only the first object appears after the counts load
- **AND** clearing the filter shows both objects with their required stage counts
- **AND** sorting by fewest stages places the first object before the second

#### Scenario: A required stage still needs a lead

- **GIVEN** an active project with no stage assignments
- **WHEN** the administrator checks Testing
- **THEN** the same selector changes from disabled to enabled, the empty field and a single block hint identify Testing, and there is no server write yet
- **AND** choosing a lead saves only that stage, preserving the previous-assignee concurrency check
- **AND** unchecking the saved stage removes only that assignment

#### Scenario: A former activity gains its first stage

- **WHEN** the administrator assigns its first stage in the same editor as any other object
- **THEN** later entries require the assigned stage and earlier weekly contributions retain their original identities

### Requirement: Weekly signals without stages

A live object with no configured stages MUST use its own complete risks. A stored red or yellow signal without a risk MUST yield no status. An explicit green confirmation MAY remain. A frozen publication MUST retain its original signal.

#### Scenario: A risk belongs to the whole object

- **GIVEN** an object with no configured stages
- **WHEN** the weekly report lists its risks and counts incomplete entries
- **THEN** the escalation carries an empty stage name and the omission bucket has an empty stage list
- **AND** the dashboard shows the owner without a leading separator
- **AND** configured stages still require valid stage references

#### Scenario: The last blocker is removed

- **GIVEN** an object with no configured stages and a stored red signal
- **WHEN** its only remaining risk lacks mitigation
- **THEN** the live object has no status
- **AND** readers can still distinguish the unexplained red mark from a missing mark
- **AND** a previously published red signal remains red

#### Scenario: A complete risk explains an older mark

- **GIVEN** an object without stages and an old red or yellow mark
- **WHEN** a complete risk is recorded for the object
- **THEN** the risk determines its live status and the older mark is no longer disclosed

### Requirement: Published data has a known format

Writers MUST stamp schemaVersion 2. The published snapshot parser MUST normalize version one once at the read boundary. Readers MUST interpret an absent snapshot version as version one, keep the published section scope and record identities, and reject versions they cannot decode. Rebuilding a historical index MUST preserve its original document ownership.

#### Scenario: A historical publication contains an activity

- **WHEN** readers open a publication without a schema version
- **THEN** its frozen signal, name, title, note, labels, group and search scope survive unchanged

#### Scenario: A weekly title belongs to just one contribution

- **WHEN** a reporter gives an object a title for one week
- **THEN** publication keeps both the displayed title and the catalogue name at publication time
- **AND** history and comparison use a catalogue name from the selected visible publications for that object
- **AND** when only historical titles survive, readers keep the frozen label without a live catalogue lookup

#### Scenario: A published contribution predates derived signals

- **GIVEN** a historical activity with its original status and no derived signal field
- **WHEN** a reader opens the published section
- **THEN** the original status supplies the frozen signal without consulting current risks
- **AND** an explicitly null derived signal stays null
- **AND** live sections keep their current risk-based rule

#### Scenario: The snapshot has a newer unknown version

- **WHEN** a report or search reader receives an unsupported schema version
- **THEN** it rejects that publication before exposing any section

#### Scenario: A risk continues across the catalogue change

- **GIVEN** a published activity and a later project with the same object identifier
- **WHEN** a reader compares both weeks within their visible sections
- **THEN** the object has one row with both frozen signals, including an explicit missing signal
- **AND** a continuing risk with the same stable identifier is counted as open and not new
- **AND** omissions follow the same object while linked labels confer no membership

#### Scenario: A converted object has no stages

- **GIVEN** a frozen object with empty assigned and owned stage lists
- **WHEN** the reader loads its items, risks, decisions and omission counts
- **THEN** each can retain an empty stage list and the same object identifier
- **AND** an empty stage list on a project record requires that evidence in the same published section
- **AND** live writes require exactly one project identifier and reject blank stage names

#### Scenario: Search spans a catalogue change

- **GIVEN** two visible weeks for the same object under its former and current names
- **WHEN** the reader asks for its records or status by either name without restricting the parent kind
- **THEN** both weeks match the same object identifier and retain their original occurrence identifiers
- **AND** filters for an explicit parent kind, linked objects, stage, author and period still apply
- **AND** records hidden by section visibility and linked labels alone cannot supply a matching name
- **AND** missing published signals remain empty even when the author's mark was red

#### Scenario: The same objects appear in personal and compiled history

- **GIVEN** one published week includes an activity and another represents it as a project
- **WHEN** a reader opens compiled history
- **THEN** each visible object counts once per week, including record-only objects
- **AND** the worst visible non-empty signal wins across authors, counting an unexplained mark at most once per object
- **AND** a risk whose object has no surviving label retains its counts with a localized unnamed-object label in comparison

### Requirement: Explicit assignments survive without widening authority

The conversion MUST reject a lead with an incompatible role or an explicit assignment across groups. It MUST preserve existing stage responsibilities without converting them into object ownership.

#### Scenario: A conversion fails safely

- **GIVEN** incompatible assignments or colliding identifiers
- **WHEN** the single Prisma migration runs
- **THEN** the transaction aborts before committing any conversion and the prior catalogue remains readable

#### Scenario: A reporter covers one stage outside their group

- **GIVEN** a stage assignment without an object lead assignment
- **WHEN** the catalogue is converted
- **THEN** the person retains exactly the assigned stage and gains no object lead assignment

#### Scenario: An administrator tries to delete an assigned lead

- **GIVEN** a user leads an object, even without stages or weekly contributions
- **WHEN** an administrator requests deletion
- **THEN** the user and assignment survive
- **AND** the response explains how to reassign the object or deactivate the user
- **AND** an assignment committed during deletion results in the same refusal

### Requirement: One choice in record editors

The item, risk, decision and carry editors MUST list report objects in one ordered
selector. An equal name MUST NOT combine distinct identities. A converted object
with no required stages MUST round-trip a weekly record without a stage picker.
An object with stages but no assignment for this author MUST NOT become weekly.

#### Scenario: Record survives reopening the editor

- **GIVEN** an assigned object with no stages and another with Development
- **WHEN** the reporter switches from Development to the weekly object and saves
- **THEN** the saved row has the weekly object's identifier and no stages
- **AND** reopening it restores the same choice without a stage control
- **AND** switching back requires the assigned stage again

### Requirement: A single printed list covers frozen report objects

The portfolio table, summary and report details MUST use the same visible
published objects. Details and table rows MUST follow severity and name order.
The template MUST preserve frozen names, author notes, item counts and signals
without consulting the current catalogue.

#### Scenario: An earlier publication includes both kinds of contribution

- **GIVEN** a published project and a legacy activity with different identifiers
- **WHEN** a reader exports the publication in either supported language
- **THEN** both have a row and a detail entry under one report objects heading
- **AND** equal names do not merge their records or signals
- **AND** a heading stays with its first entry, including an activity-only report

### Requirement: Assignment changes respect submitted work

Changing an assignment MUST update only affected draft sections. Each changed section MUST advance its version exactly once. A user with an assigned stage MUST remain until reassignment. Each decision, item and risk MUST reference a single project. Unstaged objects MUST use their weekly status and complete risks.

#### Scenario: A writer holds a stale draft

- **WHEN** a concurrent administrator changes the draft's assignments before the author saves
- **THEN** the previous version is rejected and submitted sections retain their rows and versions

#### Scenario: A user still has a stage

- **WHEN** an administrator removes that user while a stage is assigned
- **THEN** both the user and assignment survive, including when assignment wins a concurrent update

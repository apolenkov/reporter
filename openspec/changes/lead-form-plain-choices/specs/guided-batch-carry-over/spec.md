## REMOVED Requirements

### Requirement: Step 1 MUST support selective batch carry-over without duplicates

**Reason**: Separating destinations from verdicts made two different controls appear to answer the same question. A pending distribution also made it unclear which answers were saved.

**Migration**: Replace the destination form and staged Apply action with the single list below. Keep existing work identities, placement checks, canonical outcome commands and published-record retention.

## ADDED Requirements

### Requirement: One ordered list saves individual and shared answers immediately

`Last week` MUST show one ordered list of unanswered work. An earlier plan, unfinished work from the preceding week, an unconfirmed automatic carry and an older open item use the same question, `What about it?`. The list MUST NOT split these sources into groups or require an `Apply` step. A short hint MUST explain that answers save immediately and earlier reports stay unchanged.

Each eligible row MUST have one answer menu, in this order:

- `Done` records completion in the selected week.
- `Continue this week` puts the work in progress in the selected week, resuming a paused item.
- `Move to next week` places one planned occurrence in Next.
- `Paused…` asks for a reason and stores the paused state and reason together.
- `Won’t do…` asks for a reason and closes the work through the plan outcome command.

The lead MUST be able to mark individual eligible rows or toggle all of them. The shared menu MUST offer only the first three answers. A shared answer MUST process marked rows in list order, waiting for each result before taking the next row. A refusal MUST stop the batch and keep the failed and remaining rows marked. No second confirmation is needed for an ordinary answer. Existing placement conflicts still require explicit resolution.

Only the lead's own editable section MAY change. The system MUST use the existing plan verdict path, preserve `stableId`, and update an existing linked occurrence in place. The system MUST NOT merge equal titles, change an earlier report, duplicate a work on retry, bypass the submitted-section or published-lineage guards, or claim success before the server acknowledges the write.

#### Scenario: Earlier weeks load into one stable list

- **GIVEN** the last week has both a plan and unfinished work and earlier history is still loading
- **WHEN** the lead opens the first tab
- **THEN** the whole list uses row-shaped placeholders until the initial history read finishes, without a partial count, selection controls or an empty state
- **AND** all rows, the total and the selection controls appear together once loaded
- **AND** refreshing a complete list in the background keeps it visible
- **AND** the newest week comes first, then objects in the order of `This and next`, then priority work and entry order
- **AND** each row shows its work, object, progress, relevant stages, intact period label and any pause reason
- **AND** separators stay attached to the preceding fact and the answer controls align across rows

#### Scenario: A history failure is distinct from an empty list

- **WHEN** an earlier history request fails
- **THEN** the lead can retry and still sees known rows
- **AND** neither a loading placeholder nor a claim that all work is handled replaces the error

#### Scenario: The preceding report was returned or cannot be read

- **WHEN** the previous plan is unavailable and the history read finishes
- **THEN** the lead sees one explanation for the unavailable source
- **AND** the list keeps any eligible older rows and does not claim all work was answered
- **AND** when no answers remain, the tab still announces the number of known transfers if there are any
- **AND** the first tab does not announce that all work is handled when the count is unknown
- **AND** a returned draft stays private and does not supply candidates

#### Scenario: One identity has one place

- **GIVEN** the same work appears in the preceding report and older history
- **WHEN** the list is assembled or revisited
- **THEN** that identity appears once and a different identity with the same text stays separate
- **AND** completed, resolved or already answered records are not offered again
- **AND** leaving an unanswered row alone changes nothing

#### Scenario: A single answer saves immediately

- **WHEN** the lead answers an eligible row
- **THEN** the row stays visible and disabled while saving and repeated activation cannot write it twice
- **AND** after acknowledgement the unanswered count falls and the draft summary shows its outcome once
- **AND** focus moves to the next available row or the summary unless the lead has moved the cursor elsewhere

#### Scenario: The lead answers an automatically carried occurrence

- **GIVEN** the draft already contains an unconfirmed occurrence
- **WHEN** the lead moves it to next week
- **THEN** the same work appears once in Next as planned with the unconfirmed marker cleared
- **AND** a refusal to do the work instead closes the linked occurrence with the supplied reason

#### Scenario: An individual answer requires a reason

- **WHEN** the lead chooses pause or refusal
- **THEN** the reason field accepts only a non-blank visible reason within the shared length limit
- **AND** cancellation or invalid input writes nothing
- **AND** a rejected write keeps the reason available for correction or retry

#### Scenario: A shared answer succeeds only for a prefix

- **GIVEN** the lead marks three of four eligible rows and selects one shared answer
- **WHEN** the first save succeeds and the second fails
- **THEN** only the first row moves to the summary
- **AND** the error names the second work and explains the failure, and focus can return to that row
- **AND** the second and third rows remain marked, the fourth stays untouched and the marked count is two

#### Scenario: Only eligible rows can be marked

- **WHEN** the lead toggles `Select all`
- **THEN** the selection includes paused and automatically carried work eligible for an answer
- **AND** a row whose stage is no longer assigned shows the reason and offers the full form when available
- **AND** that row cannot be marked and selection alone never resumes or saves work
- **AND** toggling again clears the marks and disables the shared menu while the count remains visible

#### Scenario: A save is lost or the report changes

- **GIVEN** the lead has an unconfirmed save
- **WHEN** an answer would overwrite it
- **THEN** the lead is asked to recover the earlier save before continuing
- **AND** a missing acknowledgement leaves the affected work out of the decided summary until recovery
- **AND** switching reports or losing edit access cannot redirect a queued answer to another section

#### Scenario: The server stores an answer but the command reply is lost

- **GIVEN** the answer is unconfirmed and the work is still listed
- **WHEN** a fresh read of the same report brings back the recorded outcome for that work and the draft has no pending changes or recovery
- **THEN** the work moves to the decided summary and leaves the pending count without another write
- **AND** a refresh without that outcome leaves the unresolved work and its reason available for retry

#### Scenario: An unrelated retry is acknowledged

- **GIVEN** another work receives a save receipt after an answer failed
- **WHEN** an automatic carry is still untouched or a pause has only created the current occurrence
- **THEN** the untouched carry is not reported as a conflicting answer
- **AND** the partial pause stays open with its reason until the pause is saved

#### Scenario: A shared answer encounters an already answered row

- **GIVEN** an earlier write closed a marked row with a different answer
- **WHEN** the shared answer skips that row and saves the remaining works
- **THEN** the warning naming the conflict remains visible through the end of the shared action

#### Scenario: A published item is retained

- **WHEN** a lead continues work from a published report and reloads the draft
- **THEN** the work can be edited, moved or resolved in the selected week and cannot be deleted
- **AND** the earlier report is unchanged and the reload creates no second occurrence

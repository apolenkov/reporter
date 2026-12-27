# readable-error-copy Specification

## Purpose

Put refusals and validation in the reader's language: known server refusals
are translated while keeping dates, names and numbers, and the submit-readiness
list labels validation issues by code and known schema message.

## Requirements

### Requirement: Server refusals appear in the reader's language

Every client formatter that displays a server refusal MUST translate known fixed messages and known message
templates, keeping dates, names and numbers from the server sentence. An unknown message MUST use the dictionary
fallback: a mutation keeps the action name, and a by-code fallback uses the neutral phrase “Действие отклонено” /
“The action was rejected” for FORBIDDEN, CONFLICT and BAD_REQUEST without guessing “нет прав”, “обновите
страницу” or “проверьте данные”. Raw English server text MUST NOT reach the screen in a Russian interface, and
Cyrillic characters inside an unknown server sentence MUST NOT count as a translation. The server error contract
MUST stay unchanged when the existing code, status and message are enough.

#### Scenario: A submission after the deadline is refused

- **WHEN** a lead submits after the deadline and the server refuses with `Past deadline; submissions closed.`
- **THEN** the Russian interface says that the deadline has passed and the submission is closed
- **AND** the English sentence is not shown

#### Scenario: A refusal carries dates or a name

- **WHEN** the server refuses with `A period already exists for these dates: 2026-05-04…2026-05-10.` or with
  `Product is already attached to Beta. Detach it there before attaching it to another group.`
- **THEN** the Russian interface keeps the dates or the group name in the translated sentence

#### Scenario: A record is named as missing

- **WHEN** the server refuses with `Section <id> was not found.`, with or without the final period or the refresh advice
- **THEN** the Russian interface says that the data was not found
- **AND** the identifier is not shown

#### Scenario: A submission is refused for unconfirmed carried items

- **WHEN** the server refuses with `Confirm carried Current Week items before submitting.`
- **THEN** the reader sees that the carried items of the current week need confirmation

#### Scenario: A server sends an unknown English refusal

- **WHEN** a mutation fails with a non-internal refusal whose message is not in the catalog
- **THEN** the reader sees the named action instead of the unknown server sentence or a guessed cause
- **AND** the raw server sentence is not shown

#### Scenario: An unknown refusal reaches the by-code fallback

- **WHEN** a formatter falls back by code for an unknown text with FORBIDDEN, CONFLICT or BAD_REQUEST
- **THEN** the reader sees the neutral “Действие отклонено” phrase
- **AND** the text does not claim missing rights, ask to refresh, or ask to check the data

#### Scenario: An unknown sentence contains a Russian product name

- **WHEN** a `TRPCClientError` carries an unknown English sentence with a Russian product name
- **THEN** the sentence is not treated as already translated and the fallback is shown instead

### Requirement: Submit readiness labels validation issues by code and known schema message

The Before you submit list MUST translate section validation issues by their code and MUST translate known schema
messages by their own text, using a dictionary phrase when neither is mapped. Schema issue messages MUST NOT be
shown verbatim. A traffic-light message that matches none of the known name templates MUST use the dictionary
fallback rather than the raw English sentence.

#### Scenario: A validation issue has an unmapped code

- **WHEN** the readiness list receives a validation issue whose code has no dedicated copy
- **THEN** its label is the dictionary fallback in the active language
- **AND** the issue message is not shown

#### Scenario: The submit schema rejects a plan with a known custom message

- **WHEN** the submit payload fails the schema with `Only unfinished current work may have a next-period commitment.`
- **THEN** the blocking row shows the Russian (or English) dictionary translation of that sentence

#### Scenario: The submit schema rejects a plan with an unknown message

- **WHEN** the submit payload fails the schema with a custom message not in the dictionary
- **THEN** the blocking row uses the dictionary fallback in the active language
- **AND** the raw schema message is not shown

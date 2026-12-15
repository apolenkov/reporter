# schema-conventions Specification

## Purpose

Standardize shared Zod string formats and require index-backed foreign keys, cascades, and consistent sibling validation for the same persisted column.

## Requirements

### Requirement: Shared Schemas MUST Use Top-Level Zod String-Format Validators

Zod string-format validation in the shared schemas, the tRPC router, and the API env schema MUST use the top-level validators (`z.uuid()`, `z.email()`, `z.url()`, `z.iso.datetime()`) rather than the deprecated method-style forms (`z.string().uuid()`, `z.string().email()`, `z.string().url()`, `z.string().datetime()`). Each validator MUST retain the product's canonical accept/reject behavior.

#### Scenario: No deprecated method-style string-format validator remains

- **WHEN** the schema surface (`packages/shared/src/**/*.schema.ts`, `apps/api/src/infrastructure/trpc/trpc/trpc.router.ts`, `apps/api/src/infrastructure/config/env.schema.ts`) is scanned for `z.string().uuid(`, `z.string().email(`, `z.string().url(`, or `z.string().datetime(`
- **THEN** zero matches are found
- **AND** every string-format validation site uses the equivalent top-level validator

#### Scenario: Top-level validators preserve the canonical validation boundary

- **WHEN** the shared schemas validate identifiers, URLs, email addresses, and
  ISO datetimes
- **THEN** `z.uuid()` rejects non-RFC-4122 literals and
  `z.url().startsWith("postgresql://")` enforces the `DATABASE_URL` protocol
- **AND** the full test suite and `pnpm typecheck` prove the declared boundary

### Requirement: FK and Cascade Columns MUST Be Index-Backed

Every foreign-key column that participates in a `Prisma` relation MUST be
covered by a leftmost database index — either its own `@@index` or as the
leftmost column of a composite index — so a delete that cascades through it,
or a read that filters on it, does not force a sequential scan.

#### Scenario: CarryOver tables index their FK and cascade columns

- **WHEN** `prisma/schema.prisma` is inspected for `CarryOverRecord` and
  `CarryOverExecution`
- **THEN** `CarryOverRecord.executionId` (the `ON DELETE CASCADE` FK to
  `CarryOverExecution`) has its own `@@index`
- **AND** `CarryOverExecution.sourceReportId` and `.targetReportId` (the
  `RESTRICT` FKs to `Report`) each have their own `@@index`

#### Scenario: Review tables index their FK columns

- **WHEN** `prisma/schema.prisma` is inspected for `SectionReview` and
  `ReviewAcknowledgement`
- **THEN** `SectionReview.reviewerId` has its own `@@index`
- **AND** `ReviewAcknowledgement.groupId` has its own `@@index`, distinct
  from the existing `@@index([reportId, groupId])` in which `groupId` is not
  the leftmost column

### Requirement: Sibling Schemas Sharing A Column Use The Same Format Validator

Two shared Zod schemas declaring a field for the same underlying database column MUST use the same format-level validator for that field.

For example, `assembledReportSchema.publishedById` and
`reportPeriodSchema.publishedById` both represent `Report.publishedById`. A
schema MUST NOT validate a shared column with a looser type (e.g.
`z.string()`) than a sibling schema already uses for the identical column
(e.g. `z.uuid()`).

#### Scenario: `reportPeriodSchema.publishedById` matches `assembledReportSchema.publishedById`

- **WHEN** `reportPeriodSchema.parse` receives a `publishedById` that is not a
  valid UUID
- **THEN** parsing rejects it, the same way `assembledReportSchema.parse` already
  rejects a non-UUID `publishedById`

#### Scenario: Present review text has the same format at read and write boundaries

- **WHEN** the read model carries `RecordComment.text` or a present `SectionReview.comment` containing invisible-only text, a null byte, or more than the existing 2000-character review comment limit
- **THEN** the read boundary rejects that field with the same visible-text, null-byte and length guard as its owning write boundary
- **AND** normal read text remains byte-for-byte unchanged, including surrounding spaces and line breaks

#### Scenario: A legacy verdict has no reason

- **WHEN** a stored section verdict predates its optional reason and its read model omits the comment
- **THEN** the legacy read remains valid
- **AND** no new placeholder reason or cross-field verdict rule is introduced

### Requirement: Published projections are immutable and independently scopeable

`PublishedSectionScope` and `PublishedSearchDocument` MUST reference only their
owning `Report` through a cascading foreign key. Their frozen section, author,
group, record, and product identifiers MUST NOT reference mutable live tables,
because publication recovery may restore a snapshot without that live graph and
later ownership changes must not rewrite history.

`PublishedSectionScope` MUST have group/report and author/report indexes for
database-side admission. `PublishedSearchDocument.searchTsv` MUST be a stored
generated Russian `tsvector` with a GIN index. Both projections MUST use a
report-leftmost primary key so their Report foreign-key lifecycle is indexed.

#### Scenario: Frozen projection identifiers outlive the live graph

- **WHEN** the schema and canonical init migration are inspected
- **THEN** projection `reportId` columns cascade from `Report`
- **AND** no projection section, author, group, record, or product identifier
  has a foreign key to a mutable table
- **AND** the scope and full-text indexes match the declared query paths

### Requirement: Shared text boundaries reject selected invisible-only content

Shared `safeText` fields and report stage-name write fields MUST reject values composed only of ECMAScript whitespace and U+00AD, U+034F, U+180E, U+200B–U+200D, U+2060–U+2064 or U+FEFF. Existing null-byte rejection, length bounds, optionality and validation messages MUST remain unchanged. Read models MUST NOT apply this rule to stored values.

#### Scenario: Selected invisible characters cannot provide required text

- **WHEN** a shared text field receives any selected character alone, repeated or mixed with whitespace and the other selected characters
- **THEN** validation rejects it with the existing visible-content message

#### Scenario: Stage-name arrays use the same visible-content boundary

- **WHEN** a report write contains a stage name made only of the selected invisible characters and whitespace
- **THEN** validation rejects the stage name
- **AND** the existing stage-name array bounds and optional write-array policy remain unchanged
- **AND** a read model returns such a stored stage name exactly

### Requirement: Successful shared text validation preserves the input

Shared text and stage-name validation MUST retain the exact successful input string, including whitespace, multilingual characters, combining marks, emoji sequences and the selected invisible characters within text that otherwise passes validation. Validation MUST NOT trim, normalize or remove characters from successful input.

#### Scenario: Multilingual and combined text keeps its exact representation

- **WHEN** otherwise valid text contains Cyrillic, CJK, Arabic, decomposed accented letters, joiner-based emoji or selected invisible characters alongside visible text
- **THEN** parsing succeeds and returns the exact input string

#### Scenario: Existing length and null-byte boundaries remain effective

- **WHEN** text exceeds its caller's length bound or contains a null byte even alongside visible characters
- **THEN** validation rejects it under the existing length or null-byte rule

### Requirement: Reads of persisted report text do not re-apply author write rules

Report read models, publication snapshots first, MUST accept non-empty text
that the database already holds in item, risk and decision fields and their
stage names, review comments and verdict reasons, item-outcome and resolution
fields, and activity catalogue names, Jira accounts and weekly title overrides without re-applying the visible-content or length rules of the author
write schemas,
and MUST return it exactly as stored, without trimming, normalizing or
replacing it. Server copies of persisted rows (publication snapshots, carry-over,
section merge and the item an outcome command moves) MUST follow the same read
rule. Author write schemas MUST
keep rejecting such text in every field and stage name they validate.

#### Scenario: A stored row that the current write rule rejects is read

- **GIVEN** a stored report row whose text the current write rule rejects
- **WHEN** publication, a publication snapshot read or projection, the lead form, weekly report, carry-over, the activity catalogue or the PDF render reads it
- **THEN** the read succeeds and returns that text exactly
- **AND** the neighbouring rows of the section are returned unchanged

#### Scenario: The same text is submitted as a new write

- **WHEN** an author submits that text in any item, risk or decision field or stage name
- **THEN** the write is rejected under the existing rule

### Requirement: Shared write inputs require content outside default-ignorable characters

Shared required-text write inputs, including report stage names, MUST reject empty strings and strings containing only ECMAScript whitespace or Unicode `Default_Ignorable_Code_Point`, including reserved points in that property. Reserved non-DICP points MUST NOT be added to this set. Existing null-byte rejection, length bounds, optionality and validation messages MUST remain effective.

#### Scenario: Residual default-ignorable content cannot satisfy a new write

- **WHEN** a shared write input contains only LRM/RLM, bidi controls, Hangul fillers, Khmer signs, variation selectors, tags, shorthand or musical format characters from the DICP property
- **THEN** validation rejects the value with its existing required-content message
- **AND** repetition or addition of ECMAScript whitespace does not make the value valid

#### Scenario: Reserved membership follows the property

- **WHEN** a required-text write receives only reserved DICP points such as U+2065 or U+E0000
- **THEN** validation rejects it
- **AND** reserved non-DICP U+0378 is not classified as blank by this rule

#### Scenario: Write stage names use the same content policy

- **WHEN** a report write supplies a stage name consisting only of U+3164 and whitespace
- **THEN** stage-name validation rejects that name
- **AND** array cardinality and optional write-array rules remain unchanged

### Requirement: Default-ignorable validation preserves successful write strings

Shared write validation MUST return each successful input string exactly as received, including whitespace, DICP characters, combining sequences, emoji and directionality controls. It MUST NOT strip, trim or normalize input. A code point outside whitespace and DICP satisfies this content rule; other existing validation rules still apply.

#### Scenario: Multilingual and emoji formatting remains intact

- **WHEN** otherwise valid text contains Arabic with ALM, Hebrew with bidi isolation, Persian with ZWNJ, a Mongolian letter with a selector, CJK with an ideographic selector, a variation-selector emoji, a ZWJ emoji or an emoji tag flag
- **THEN** parsing returns the exact input string, including all original formatting code points

#### Scenario: Existing rejection rules are independent

- **WHEN** input containing content outside whitespace and DICP has a null byte or exceeds its caller's length bound
- **THEN** the corresponding existing validation rule still rejects it

### Requirement: Unicode-dependent content classification is versioned

The validation acceptance record MUST identify Node, its Unicode data version, and supported browser engine versions with their RegExp Unicode data versions or an explicitly unresolved status. Before adopting or upgrading an engine, the effective DICP sets MUST be compared with the approved baseline; an unresolved version or changed set MUST receive compatibility review before delivery.

#### Scenario: Engine upgrades do not silently change accepted input

- **WHEN** Node or a supported browser engine is introduced or upgraded
- **THEN** acceptance records identify its version and Unicode classification evidence
- **AND** changed DICP membership receives policy and stored-value compatibility review before delivery

### Requirement: Expanded write classification follows stored-read compatibility

Expanded DICP write rejection MUST be delivered only after the invisible-only safe-text rejection and the stored-read compatibility change for activity, carry-over, report and PDF text are in main. Existing stored report, carry-over and PDF strings MUST remain readable under the read contract owned by the stored-read compatibility change. Expanded stored-value clearance MUST use the new property coverage rather than reuse the earlier selected-character scan.

#### Scenario: Existing filler-only content remains readable

- **GIVEN** stored report content contains U+3164 alone
- **WHEN** stricter new-write validation is delivered
- **THEN** reading, carry-over and PDF consumption remain governed by the compatible stored-read contract
- **AND** new writes of that value are rejected

#### Scenario: Stored stage-name reads are independent of new-write classification

- **GIVEN** stored-read compatibility is in main and stored stage names contain U+3164 alone
- **WHEN** current report read models consume those stage names after the DICP write rule is expanded
- **THEN** reading succeeds and preserves the exact stored names under the stored-read contract
- **AND** new writes of the same names are rejected under the write contract

#### Scenario: Local clearance is scoped to the expanded set

- **WHEN** delivery readiness for expanded DICP validation is assessed
- **THEN** the acceptance record contains a separate expanded-set stored-value scan or explicit migration decision
- **AND** local results do not claim to establish production data safety

### Requirement: Activity text is written through its format guard and read as stored

ProjectActivity name and each jiraAccounts element MUST use the existing safeText format guard at create and update boundaries with their unchanged name200 and account100 bounds. The read model MUST return the stored text through storedText: it MUST reject an empty string and text that contains a null byte, and MUST accept every other string exactly as stored, including text that safeText would refuse. Existing read defaults/readonly and cardinality/UUID policies MUST remain unchanged.

#### Scenario: Malformed persisted display text

- **WHEN** Activity read parsing receives an empty string or null-byte text in name or a Jira account
- **THEN** the owning shared parser rejects that field

#### Scenario: Stored text is read as stored

- **WHEN** Activity read parsing receives whitespace-only text, zero-width-only text, visible surrounding spaces, multiline text or text longer than the write bound
- **THEN** it returns the string with its exact bytes
- **AND** its existing collection contracts remain unchanged

#### Scenario: A writer submits text that safeText refuses

- **WHEN** Activity create or update receives whitespace-only, zero-width-only or null-byte text in name or a Jira account
- **THEN** the shared parser rejects the write

# authorized-report-retrieval Specification

## Purpose

Define the server-owned search-plan validation, period-source selection, and authorization boundary used by the Lead Report Assistant.

## Requirements

### Requirement: A strict SearchPlan expresses user intent without internal controls

`@weeklyreport/shared` MUST own the compact strict `SearchPlan` wire contract, including its field names, enum literals, normalization defaults, no-filter values, bounds, and cross-field rules. It MUST own the Zod schemas and inferred types for report periods, authors, subjects, stages, record kinds, item/risk/decision/status filters, retrieval mode, output mode, grouping, requested limit, and exhaustive intent. Optional user filters MAY be omitted and normalized only through the documented defaults; normalization MUST NOT invent a product or authorization choice. Similarity thresholds, vector dimensions, candidate limits, database IDs, clarification tokens, and ACL decisions MUST NOT be tool parameters.

#### Scenario: Planner omits optional fields

- **WHEN** the planner omits optional filter fields from an otherwise valid plan
- **THEN** the shared schema materializes only the documented defaults and explicit no-filter values
- **AND** the normalized plan remains subject to all cross-field validation

#### Scenario: Planner requests last week's blockers

- **WHEN** the planner requests blocker or open-risk records for the previous report period
- **THEN** the shared schema accepts a compact plan containing that period and those filters without unrelated empty collections

#### Scenario: Planner requests one author's current work

- **WHEN** the planner requests current-period work for an author reference such as “Petrov”
- **THEN** the shared schema preserves the author reference for server-side authorized entity resolution
- **AND** it does not require unrelated subject, stage, decision, or risk fields

#### Scenario: Planner includes an internal control

- **WHEN** a plan contains a database identifier, ACL choice, vector dimension, similarity threshold, or unknown field
- **THEN** strict shared validation rejects the plan before retrieval

#### Scenario: Planner explicitly omits a mode-specific value

- **WHEN** the planner explicitly selects named-period or semantic-retrieval mode but omits its required reference or query
- **THEN** shared validation rejects the plan without silently inventing the missing value

#### Scenario: Planner emits the documented no-filter shape

- **WHEN** a filter dimension is absent from user intent
- **THEN** the plan uses the contract's explicit empty-array or null representation
- **AND** any omitted structural fields use only the contract's documented defaults

#### Scenario: Decision filters are requested

- **WHEN** the user asks for open, resolved, overdue, due-today, upcoming, on-time, late, or deadline-less decisions
- **THEN** the plan uses the documented assistant-owned Decision classification
- **AND** the server derives it from `resolvedAt`, `deadline`, trusted server date, and configured timezone without adding persisted Decision state

#### Scenario: Structured intent has no semantic residual

- **WHEN** a plan selects `structured` retrieval
- **THEN** schema refinement requires `semanticQuery` to be null

#### Scenario: Semantic intent includes a residual concept

- **WHEN** a plan selects `semantic_ranked` retrieval
- **THEN** schema refinement requires a non-empty residual semantic query and at least one semantic-capable record kind

### Requirement: Period resolution selects exactly one canonical source per report

The report search repository MUST read the current editable `open` or `reopened` report from live report-section data and MUST read published history from parsed immutable `Report.publishedSnapshot` sections. A report occurrence MUST NOT combine live and snapshot content. Unless the user specifies another range, the assistant MUST search the current editable report plus the three latest published reports.

#### Scenario: Default range is available

- **WHEN** a Lead asks a report question without specifying a period range
- **THEN** retrieval selects the current editable report and at most three latest published snapshots

#### Scenario: Four published reports are requested

- **WHEN** a Lead asks for the last four published reports without including the current draft
- **THEN** retrieval selects four published snapshots and excludes the current live report

#### Scenario: Published live rows drift after publication

- **WHEN** a published report's live rows differ from its frozen snapshot
- **THEN** assistant retrieval returns the frozen snapshot content only

### Requirement: Lead authorization is applied before candidate projection

The structured retriever MUST default author scope to the current Lead. The Lead's own section MAY expose its authorized product- and activity-parented content. Every foreign section MUST require the caller to own a section in that report and to currently share at least one non-archived product with the target author, then MUST pass through the existing `filterSectionToSharedProducts` policy before any `SearchCandidate` is created.

#### Scenario: Lead searches an own activity note

- **WHEN** the selected report contains the Lead's own attached activity with a note
- **THEN** the note may become an authorized Activity-status candidate

#### Scenario: Lead searches a foreign co-owner section

- **WHEN** the Lead and target author currently share a non-archived product and the caller owns a section in the selected report
- **THEN** retrieval exposes only product-parented records and statuses for currently shared products
- **AND** it omits foreign activities, activity-parented records, notes, comments, reviews, paused reasons, unshared products, and decisions without an accessible product parent

#### Scenario: Lead lacks foreign report access

- **WHEN** a foreign author exists but the caller lacks an own section in that report or current shared-product ownership
- **THEN** the author and their content are absent from candidates and clarification options
- **AND** the outcome does not reveal whether the inaccessible author exists

### Requirement: Current snapshots retain Activity Jira aliases

The shared `sectionActivitySchema` MUST require `jiraAccounts` so newly published snapshots freeze Activity aliases. Current read-model producers MUST populate the field from the authoritative Activity record. Historical snapshot compatibility is outside the current-only MVP contract.

#### Scenario: A new report is published with Activity aliases

- **WHEN** an Activity with Jira accounts is included in a published snapshot
- **THEN** the snapshot preserves those aliases for future accessible entity resolution

### Requirement: Candidate projection is immutable and non-persistent

After source selection and authorization, a pure projector MUST create a discriminated `SearchCandidate` union for Item, Risk, Decision, Product status, Stage status, and Activity status. Candidate occurrences MUST retain report, section, author, subject, period, record identity, and optional lineage identity. Candidate projection MUST NOT persist a search-document copy of report text and MUST NOT deduplicate carry-over occurrences across reports.

The ordinary assistant projection MUST exclude incomplete risks and decisions before candidate creation, risk-derived statuses and aggregates, including for an author’s own section. After the existing authorization and subject scope, the assistant response MUST disclose scoped omissions separately from search matches without disclosing incomplete text. Missing historical omission metadata MUST be reported as unknown, not zero.

#### Scenario: A carried Item appears in four reports

- **WHEN** one lineage appears as four authorized report occurrences
- **THEN** projection produces four distinct candidates with the shared lineage retained separately

#### Scenario: A foreign section reaches projection

- **WHEN** projection receives a foreign visible section occurrence
- **THEN** that occurrence has already passed the shared-product lens and contains no private foreign fields

#### Scenario: Incomplete risk in an authorized live section

- **GIVEN** an authorized live section contains an incomplete blocked risk and a complete risk
- **WHEN** assistant retrieval projects and aggregates candidates
- **THEN** only the complete risk becomes a candidate and the incomplete risk does not floor derived status
- **AND** the assistant discloses scoped omissions without the incomplete text

#### Scenario: Foreign inaccessible omissions and legacy metadata

- **WHEN** a request includes a foreign section outside its authorized subject lens or a legacy snapshot without omission metadata
- **THEN** inaccessible omissions do not affect counts or disclose existence
- **AND** the legacy omission state is unknown rather than zero

### Requirement: Exact filters precede and bound every semantic operation

The structured retriever MUST apply authorized reports, section scopes, subjects, stages, record kinds, item filters, risk severity, decision state/timing, canonical health, carry-over, and priority filters before semantic ranking. Values within one dimension MUST combine as OR; dimensions MUST combine as AND. Semantic ranking MUST NOT add, recover, or query candidates outside the exact result.

#### Scenario: Exact filters return no candidates

- **WHEN** the authorized structured filters produce an empty set
- **THEN** retrieval returns `no_results` without requesting an embedding
- **AND** it does not broaden a period, author, product, kind, or status filter

#### Scenario: Vector storage contains another accessible-looking hash

- **WHEN** pgvector contains an embedding whose hash is not in the current exact candidate set
- **THEN** that row is excluded from ranking and cannot appear in the answer

### Requirement: Semantic content is deliberately narrow

Embeddings MUST be built only from Item text; Risk risk, impact, and mitigation; Decision text and impact; and Activity name plus a non-empty note. Product status, Stage status, and Activity status without a note MUST NOT receive embeddings. Author, product, and stage names MUST NOT be appended to record embedding text.

#### Scenario: Product status is requested by exact subject

- **WHEN** a Lead asks for a product's status without a semantic topic
- **THEN** the plan uses structured retrieval and returns the derived status fact without a vector lookup

#### Scenario: Semantic records need supporting status

- **WHEN** semantic ranking finds textual records for a product or stage
- **THEN** ContextBuilder may attach authorized exact status facts as supporting context without assigning them a fabricated similarity score

### Requirement: Aggregation and output limits are deterministic

The server MUST compute counts, comparisons, grouping, and status summaries over the complete retrieved set before evidence truncation. Structured and semantic ordering MUST have stable tie-breakers. Ordinary bounded answers MUST report truncation explicitly; an exhaustive request or semantic candidate set beyond its hard limit MUST return `result_set_too_large` rather than silently omit candidates.

#### Scenario: Count exceeds the answer context budget

- **WHEN** the complete authorized result contains more records than can be sent as answer evidence
- **THEN** the reported count still reflects the complete set

#### Scenario: Explicit show-all exceeds the hard limit

- **WHEN** the Lead requests exhaustive output beyond the configured maximum
- **THEN** the assistant returns `result_set_too_large` and requests narrower filters

### Requirement: One assistant request uses one trusted server date

The `leadForm.assistant` procedure MUST capture one trusted server instant at
the start of assistant execution. Planner date, report-period selection,
Decision filters and grounded Decision aggregates MUST use that same instant
and server timezone throughout the request. A later request MUST capture its
own current instant.

#### Scenario: Midnight passes after exact Decision filtering

- **GIVEN** a request selects an open Decision with `due_today` timing
- **WHEN** semantic retrieval completes after midnight in the server timezone
- **THEN** the grounded Decision timing remains `due_today` for that request
- **AND** its aggregates remain consistent with the exact filter

#### Scenario: A later request sees the new calendar date

- **GIVEN** an unresolved Decision was due on the previous server calendar date
- **WHEN** a new assistant request starts after midnight
- **THEN** its planner and Decision classification use the new date
- **AND** the Decision is classified as `overdue`

### Requirement: Authorized weekly Activity references preserve presentation

The Lead assistant `ReportAssistantService.answer` MUST resolve an authorized live Activity by its effective weekly title or catalogue name without changing its identity. Published references MUST use frozen snapshot labels. Foreign Activity presentation MUST remain excluded by the existing authorization lens.

#### Scenario: Lead names a weekly Activity title

- **WHEN** a Lead references the visible weekly title of an authorized live Activity
- **THEN** the assistant resolves the same Activity that its catalogue name identifies
- **AND** normalized matching and null or absent title fallback remain supported

#### Scenario: Foreign title remains private

- **WHEN** another Lead's Activity title is named through shared-product access
- **THEN** the assistant does not resolve or reveal that private Activity

### Requirement: Complete grounding obeys the configured estimated budget

The Lead assistant `ReportAssistantService.answer` MUST check the final serialized grounding estimate, including complete aggregates, against its existing configured context budget. If that shape exceeds the budget, it MUST return `result_set_too_large` before answer or citation-repair requests. It MUST NOT reduce complete counts or groups to fit the budget.

#### Scenario: Complete aggregates alone exceed the budget

- **WHEN** authorized complete groups exceed the configured grounding estimate budget even without answer evidence
- **THEN** the assistant returns `result_set_too_large` without requesting an answer or repair
- **AND** its authenticated-user lease is released

#### Scenario: Complete groups fit the budget

- **WHEN** the same complete groups fit the configured grounding estimate budget
- **THEN** the answer receives every group and the complete count

### Requirement: Assistant omission notice describes selected authorized sources

Assistant disclosure MUST use selected periods and authorized author/subject/stage/kind scope before text or semantic matching and result truncation. It MUST be labelled corpus coverage, not a count of matching missing facts. Incomplete text MUST NOT enter candidates, embeddings or answer grounding. Empty exact results retain `no_results` and MUST NOT request an embedding.

#### Scenario: No result with scoped omissions

- **WHEN** exact filters yield no complete candidates in an authorized selected corpus with incomplete decisions
- **THEN** the response retains `no_results`, adds the corpus coverage notice and makes no semantic or answer claim about those decisions
- **AND** no inaccessible subjects become entity clarification options from omission metadata

#### Scenario: Resolved filters narrow coverage independently of matches

- **WHEN** a request selects an author, Product or Activity, stage set, or record kind
- **THEN** coverage includes only omission buckets admitted by those same resolved filters and the current authorization lens
- **AND** a record covering multiple selected stages contributes once
- **AND** linked Activity inclusion uses the same readable Activity links as candidate filtering

#### Scenario: No incomplete-capable kind or no resolved corpus

- **WHEN** the request excludes both risks and decisions, or a requested entity cannot be resolved from the readable catalog
- **THEN** the response carries known-zero omission coverage
- **AND** private omission buckets do not supply an entity or broaden the request

#### Scenario: Legacy unknown respects the selected authorization scope

- **WHEN** a selected readable scope predates omission metadata
- **THEN** its omission coverage remains unknown
- **AND** an author or foreign Product outside the selected authorized scope contributes neither counts nor unknown state

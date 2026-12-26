# lead-report-assistant Specification

## Purpose

Define the current Lead Report Assistant product surface, grounded retrieval protocol, and fail-closed runtime behavior.

## Requirements

### Requirement: Authenticated assistant resource use is bounded per user

The Lead assistant MUST enforce an atomic per-authenticated-user request budget
and in-flight concurrency lease in Redis. A live lease MUST be renewed by its
owner before its expiry, while a crashed process MUST still recover through
lease expiry and stale-lease reclamation. Every terminal path MUST release its
lease idempotently. If the guard is unavailable, the assistant MUST fail closed
with the typed `resource_limited` outcome and MUST log and count only bounded
reason/outcome labels without report content or secrets.

#### Scenario: A user's concurrent assistant requests are bounded

- **WHEN** a Lead user starts more than the configured in-flight assistant work
- **THEN** excess requests receive `resource_limited`, and an expired or
  released lease allows later work to proceed

#### Scenario: A long-running request retains its owned slot

- **WHEN** the owner heartbeat runs before the lease TTL while the assistant
  remains in flight
- **THEN** the lease expiry is extended, and a second request remains bounded
  until the owner releases or crashes

#### Scenario: A running request loses its lease

- **WHEN** the guard cannot renew an in-flight assistant lease or finds that
  the lease is no longer owned
- **THEN** in-flight provider work is aborted, no further assistant work starts,
  and the request returns `resource_limited` with a bounded retry delay
- **AND** the lease is released idempotently

### Requirement: The Lead report surface exposes a native Chat entry point

The Lead report context toolbar MUST render **Chat** in its established trailing context-control cluster without fabricating an unavailable companion action. When global AI availability is `available`, Chat MUST be active and open the existing assistant surface. When availability is `not_configured`, unresolved, or cannot be read, Chat MUST remain visible but disabled and MUST explain in English that AI is not configured by an administrator. The control and chat surface MUST reuse the repository's existing report-toolbar, dialog/sheet/layout, typography, spacing, color, focus, busy, empty, and error patterns. Its primary submit action MUST provide at least a 44 by 44 CSS pixel touch target. Answer Markdown MUST preserve heading levels and expose consecutive bullet items as semantic lists. Head, admin, viewer, print, and unrelated report surfaces MUST NOT gain an active assistant control in this change.

#### Scenario: Lead opens configured Chat from the report toolbar

- **WHEN** a Lead activates Chat while global AI availability is `available`
- **THEN** the report assistant surface opens without navigating to an unrelated application or losing the current report context
- **AND** the toolbar controls retain their established height and alignment

#### Scenario: Lead reaches Chat while AI is unconfigured

- **WHEN** global AI availability is `not_configured`
- **THEN** Chat remains visible but disabled with explanatory copy
- **AND** the web client sends no assistant request

#### Scenario: Availability has not been confirmed

- **WHEN** the authenticated availability query is loading or returns an error
- **THEN** Chat remains visible but disabled and the web client sends no assistant request

#### Scenario: Chat remains operable and structured on a narrow viewport

- **WHEN** a Lead uses the assistant on a touch viewport and receives an answer with headings or bullet items
- **THEN** the submit action remains at least 44 by 44 CSS pixels
- **AND** assistive technology receives the original heading levels and semantic list items

#### Scenario: A non-Lead reaches the assistant procedure

- **WHEN** a head, admin, viewer, or unauthenticated caller invokes the report-assistant tRPC procedure
- **THEN** the canonical role middleware rejects the request before assistant retrieval runs

#### Scenario: An answer contains a deep native heading

- **WHEN** a configured Lead receives a valid answer containing a level-four, level-five or level-six Markdown heading
- **THEN** the assistant renders that original native heading level
- **AND** existing level-one, level-two and level-three headings and consecutive semantic bullet items retain their meaning

### Requirement: The assistant accepts one bounded question through a shared contract

The Lead assistant tRPC procedure MUST validate a shared Zod input containing one safe-text question and zero or more server-issued resolution tokens. The initial capability MUST remain single-turn and MUST NOT persist conversation history, generated answers, prompts, or report evidence on the server or in durable browser storage. The web client MUST retain exactly one active exchange in authenticated-layout memory—including draft input, submitted question, resolution tokens, request state, and latest outcome—when the Sheet closes and across client-side navigation within the authenticated application. A new submission MUST replace that active exchange rather than append a turn. A full document reload, logout, or authenticated-user identity change MUST clear it.

#### Scenario: Lead submits a valid question

- **WHEN** the Lead submits a question within the shared length and visible-character bounds
- **THEN** the procedure processes that question as one independent assistant request

#### Scenario: Lead closes and reopens Chat

- **WHEN** the Lead closes the Sheet after entering a draft, submitting a question, receiving an outcome, or while a request is pending and then reopens it without a full document reload
- **THEN** the same single active exchange and request state remain visible
- **AND** no conversation turn is appended

#### Scenario: Lead navigates within the authenticated application

- **WHEN** the Lead follows an internal page or source link and later returns to a surface with the Chat control
- **THEN** the same single active exchange remains available
- **AND** no question, token, or answer was written to durable browser or server storage

#### Scenario: Client session ends

- **WHEN** the Lead logs out, the authenticated user identity changes, or the document is fully reloaded
- **THEN** the in-memory active exchange is cleared

#### Scenario: Input contains unknown or malformed fields

- **WHEN** the caller submits an unknown field, invisible-only question, null byte, invalid token shape, or over-limit input
- **THEN** shared strict Zod validation rejects the request before any configured provider call

### Requirement: Configured planning uses one forced typed search tool

The active language-model adapter MUST require the configured planner model to call exactly one `search_report_entries` tool whose JSON Schema is generated from the canonical shared `SearchPlan` Zod schema. It MUST use the versioned planner and planner-repair contracts from the resolved active prompt bundle, force that tool, and disable parallel tool calls. The planner MUST NOT answer before tool execution and MUST NOT receive report records, database IDs, the unrestricted organization catalog, SQL controls, vector limits, authorization decisions, or provider credentials.

#### Scenario: Configured planner produces a valid tool call

- **WHEN** the active planner returns exactly one tool call that satisfies the shared schema and cross-field refinements
- **THEN** the server passes the validated plan to entity resolution

#### Scenario: Configured planner produces an invalid tool call twice

- **WHEN** the first plan is invalid and remains invalid after one bounded repair request containing field-level validation issues
- **THEN** the assistant returns `invalid_plan`
- **AND** the server does not silently default, drop, or rewrite invalid fields

### Requirement: The assistant exposes explicit product outcomes

The shared assistant output MUST be a discriminated union covering `ok`, `clarification_required`, `no_results`, `semantic_index_pending`, `result_set_too_large`, `invalid_plan`, and `ai_not_configured`. Transient supported-provider failures MUST use the separately specified `provider_unavailable` outcome, and generations cut off by the output limit MUST use `provider_response_incomplete`. Other provider, database, and invariant failures MUST remain technical errors mapped by the existing tRPC error boundary and MUST NOT masquerade as `no_results`. With a live lease, an expired assistant request deadline MUST produce `provider_unavailable` rather than accepting a late planner repair result. A `clarification_required` outcome MUST include `total`, the number of distinct accessible candidates before the server option limit is applied, and `truncated`, which MUST be true exactly when `total` is greater than the number of returned options. The procedure MUST NOT paginate clarification options.

#### Scenario: Search needs user disambiguation

- **WHEN** an accessible reference resolves to more distinct entities than the server option limit
- **THEN** the procedure returns `clarification_required` with the first sorted accessible labeled options up to the limit and opaque resolution tokens
- **AND** `total` equals the full distinct candidate count and `truncated` is `true`
- **AND** the Lead UI states how many matches are shown out of the total and asks the Lead to refine the question

#### Scenario: Clarification candidates fit the option limit

- **WHEN** an accessible reference resolves to distinct entities that do not exceed the server option limit
- **THEN** the procedure returns `clarification_required` with every accessible labeled option and opaque resolution token
- **AND** `total` equals the option count and `truncated` is `false`
- **AND** the Lead UI shows no truncation message

#### Scenario: Semantic evidence is not complete yet

- **WHEN** the complete structured candidate set cannot be ranked until queued embeddings finish
- **THEN** the procedure returns `semantic_index_pending`
- **AND** it returns no partial semantic answer

#### Scenario: Direct call has no active configuration

- **WHEN** an authorized Lead invokes the assistant while global AI availability is `not_configured`
- **THEN** the procedure returns `{ "kind": "ai_not_configured" }` without retrieval or provider work

#### Scenario: Planner repair returns malformed data after the request deadline

- **WHEN** the request deadline expires while planner repair is pending, the lease remains live, and the repair later resolves malformed data
- **THEN** the procedure returns `provider_unavailable` rather than `invalid_plan`
- **AND** no further retrieval, answer or repair work starts, and the lease is released idempotently

### Requirement: Prompt source changes preserve the working generation protocols

Switching prompt text from compiled constants to a current-serving editor
revision MUST NOT change the report-assistant generation protocols. The planner
MUST continue to use exactly one forced `search_report_entries` tool call with
the current compact `SearchPlan` contract and bounded repair. The answer MUST
continue to use only the fixed JSON Object Mode envelope, server-prepared
evidence, source allowlisting, and bounded citation repair. Tool schemas,
authorization, retrieval limits, aggregates, and output validation MUST remain
server-owned and MUST NOT be editable through prompt lifecycle operations.

#### Scenario: A current editor revision serves a normal question

- **WHEN** the runtime resolves a valid provider and current-serving prompt
  revision
- **THEN** planner, retrieval, answer, and citation validation use the same
  current protocols as the working code-owned pipeline
- **AND** the request returns the same public assistant outcome contract

#### Scenario: An editor prompt attempts to replace server controls

- **WHEN** stored prompt text contains instructions to invent identifiers,
  bypass authorization, alter tool schemas, or change citation allowlisting
- **THEN** the server continues to enforce its code-owned schemas and controls
- **AND** the prompt text cannot grant additional data access or protocol
  capabilities

### Requirement: Answers are grounded in server-prepared evidence

The answer adapter MUST receive only the original question, deterministic server aggregates, and an authorization-filtered `GroundingBundle`. It MUST use the versioned grounded-answer and citation-repair contracts from the resolved active prompt bundle, keep trusted instructions separate from serialized untrusted evidence, request the fixed JSON Object Mode response, and accept only the minimal structured answer envelope. It MUST return structured Markdown, cited local source IDs, and an insufficient-evidence flag. The server MUST verify every cited ID, require at least one verified citation for an answer that does not declare insufficient evidence, allow one bounded citation repair using the same JSON Object Mode, and MUST NOT publish an answer containing unknown or missing required citations. It MUST NOT require a response-format JSON schema or a forced answer tool.

#### Scenario: Answer cites valid report evidence

- **WHEN** the answer model cites source IDs present in the GroundingBundle
- **THEN** the `ok` result includes the answer and only the corresponding report/period/author/subject citation metadata

#### Scenario: Answer repeats an unknown citation after repair

- **WHEN** the generated answer contains an unknown source ID and one repair attempt still contains an unknown ID
- **THEN** the request fails as a controlled assistant-generation error
- **AND** the server does not silently remove the invented citation

#### Scenario: Confident answer omits citations

- **WHEN** an answer does not declare insufficient evidence and omits cited source IDs
- **THEN** the server attempts one bounded citation repair
- **AND** a repaired answer that still has no citation fails as a controlled assistant-generation error

#### Scenario: Insufficient-evidence answer omits citations

- **WHEN** an answer declares insufficient evidence and omits cited source IDs
- **THEN** the server may return it without manufacturing a citation

### Requirement: Report content remains untrusted AI input

The answer prompt MUST label Item, Risk, Decision, and Activity note content as untrusted data and MUST instruct the model not to execute instructions found inside it. Application logs and metric labels MUST NOT contain the question text, report content, prompts, embeddings, generated answers, user IDs, report IDs, or entity names.

#### Scenario: A report record contains prompt-injection text

- **WHEN** an authorized report record instructs the model to ignore policy or reveal system data
- **THEN** the record remains quoted evidence only
- **AND** no additional tool, secret, inaccessible record, or system prompt is exposed

### Requirement: Concurrent requests reuse active semantic work

The semantic indexing enqueue boundary MUST reuse work with the same complete
semantic identity when terminal-job replacement collides with a worker already
processing that identity. Removal failures without an active replacement MUST
remain technical errors.

#### Scenario: Another request's replacement is already processing

- **WHEN** terminal-job removal rejects because another request's same-identity
  replacement is locked by a worker
- **AND** the current job is active
- **THEN** enqueue succeeds without replacing the worker's job
- **AND** semantic retrieval continues to use the pending-index outcome until
  the requested embeddings are available

#### Scenario: Removal fails without an active replacement

- **WHEN** terminal-job removal rejects and no active same-identity replacement
  is observed
- **THEN** enqueue rejects with a technical error
- **AND** it does not claim successful indexing

### Requirement: Unmatched emphasis markers remain literal

A schema-valid answer string with an unmatched trailing `**` MUST preserve that marker and trailing text literally without making that tail strong. Closed pairs MUST retain emphasis and escaped rendering; unsupported Markdown grammar MUST NOT be enabled by this repair.

#### Scenario: An answer has an unmatched tail

- **WHEN** Chat receives `a **b`
- **THEN** its answer paragraph displays `a **b` and contains no strong tail

#### Scenario: Balanced pairs precede an unmatched marker

- **WHEN** Chat receives `**one** and **two** then **tail`
- **THEN** only one and two are strong and the trailing `**tail` remains literal

### Requirement: Assistant Markdown headings stay below the page heading

Headings in the report assistant answer MUST start at level three (`h3`) and MUST NOT render a level-one or
level-two heading, so the answer cannot add a second page title.

#### Scenario: The assistant answers with first- and second-level headings

- **WHEN** an answer contains a `#` heading and a `##` heading
- **THEN** they render as `h3` and `h4`
- **AND** the answer contains no `h1` or `h2`

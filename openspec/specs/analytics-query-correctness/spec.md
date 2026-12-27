# analytics-query-correctness

## Purpose

Keep analytics query results correct under lead scoping, republished periods, frozen publication snapshots and omission disclosure. Cache-key hashing and cache invalidation fencing live in `analytics-cache-freshness`.

## Requirements

### Requirement: trafficLightHistory's lead filter scopes section aggregation

When `TrafficLightHistoryInput.leadId` is set, the query MUST restrict which
sections are aggregated into the output rows to that lead's own sections,
not only which reports qualify for inclusion.

#### Scenario: a leadId-filtered call returns only that lead's projects

- **WHEN** `trafficLightHistory` is called with `leadId` set to a specific
  lead who shares report periods with other in-scope leads
- **THEN** the returned `rows` contain only projects drawn from that lead's
  sections
- **AND** projects belonging solely to other in-scope leads' sections are
  absent from the result

### Requirement: Analytics uses one report in effect per period label

`trafficLightHistory`, `periodComparison`, and `leadVelocity` MUST use the
same report in effect for each UTC period label (`isoDateOnly(periodEnd)`).
Only reports satisfying `status: 'published'`, `periodStatus: 'published'`,
and `archived: false` are eligible. Among eligible reports admitted by the
caller's frozen group scope, the latest snapshot `publishedAt` wins; equal
publication times are resolved by latest `createdAt`, then lexicographically
greatest report `id`. The time component of `periodEnd` and database row
order MUST NOT change the winner within a period label.

The winning snapshot alone supplies project names, statuses, risks, and lead
activity for that label. Missing projects and null traffic-light values MUST
NOT fall back to an older report. An optional lead filter MUST be applied
after choosing the report in effect, so an omitted lead cannot resurrect an
older publication.
If a project occurs in multiple admitted sections of that snapshot, history
and comparison MUST use the worst non-null status across its occurrences
(`aggregateTrafficLight`, as the published report does), and null only when
every occurrence is null. Comparison's project name is the last occurrence.

#### Scenario: A later publication omits a project's status

- **GIVEN** an earlier eligible report contains a green project status
- **AND** the report in effect omits that project or has a null status
- **WHEN** history and comparison read that period
- **THEN** neither returns the older green status
- **AND** an explicitly null project keeps its name and null status

#### Scenario: An archived report has a later publication timestamp

- **GIVEN** a published non-archived report and a later archived report share a label
- **WHEN** any published-floor analytics query reads that label
- **THEN** only the non-archived report is eligible

#### Scenario: Publication and creation timestamps are equal

- **GIVEN** two eligible reports share a period label and publication and creation times
- **WHEN** analytics reads the reports in either database row order
- **THEN** the lexicographically greatest report id wins in every query

#### Scenario: A requested lead is absent from the report in effect

- **GIVEN** an earlier report contains a lead's section
- **AND** the report in effect omits that lead
- **WHEN** history is filtered to that lead
- **THEN** it returns no projects from the earlier report

#### Scenario: Two snapshot sections contain the same project

- **GIVEN** the report in effect contains the same project in two admitted sections
- **AND** the sections contain different statuses, including a possible null
- **WHEN** history and comparison read that period
- **THEN** both use the worst non-null status across the occurrences, regardless of section order
- **AND** a null occurrence never masks a non-null status; the result is null only when all are null

### Requirement: leadVelocity reports truthful submission counts by period label

`leadVelocity` MUST produce one row per eligible period label using its
report in effect. Each lead represented in the winning frozen snapshot MUST
appear once. `submittedSections` MUST be 1 when that lead's section status
is `submitted`, otherwise 0. Leads with non-submitted sections MUST remain
in the output; mutable live users MUST NOT supply historical membership.

#### Scenario: a republished period collapses into one row

- **WHEN** two eligible published reports share the same `periodEnd` calendar day
  (a republished period)
- **THEN** `leadVelocity`'s output contains exactly one row for that period
  label
- **AND** that row's `leads` array comes only from the report in effect

#### Scenario: A published snapshot contains an unsubmitted lead section

- **GIVEN** the report in effect contains one submitted and one draft lead section
- **WHEN** `leadVelocity` reads that period
- **THEN** both leads appear with `submittedSections` values of 1 and 0 respectively

#### Scenario: An older submission is replaced by a non-submitted section

- **GIVEN** an older report contains a submitted section for a lead
- **AND** the report in effect contains a draft section for that lead
- **WHEN** `leadVelocity` reads that period
- **THEN** that lead's `submittedSections` is 0

### Requirement: Published-floor analytics queries exclude reopened periods

Published-floor analytics queries MUST require both companion `status:
'published'` and `periodStatus: 'published'`, plus `archived: false`. A publication-marked report whose
period is currently reopened MUST be absent from `trafficLightHistory`,
`leadVelocity`, and `periodComparison` until it is re-published.

#### Scenario: A reopened period is absent from analytics

- **GIVEN** a report with `status: 'published'` and `periodStatus: 'reopened'`
- **WHEN** any published-floor analytics query covers that report's period
- **THEN** the query returns no data derived from that report

#### Scenario: A re-published period reappears in analytics

- **GIVEN** the same report has been re-published and its `periodStatus` is
  `'published'` again
- **WHEN** any published-floor analytics query covers that report's period
- **THEN** the report's re-published sections are included normally

### Requirement: Settled analytics facts come only from the publication snapshot

`trafficLightHistory`, `leadVelocity`, and `periodComparison` MUST derive
published facts from the validated immutable
`publishedSnapshot`. They MUST NOT reconstruct statuses, risks, lead activity,
or group ownership from mutable `ReportSection`, `ProjectStatus`, `Risk`, or
`User` rows. DB-side admission MAY use `PublishedSectionScope`, but the returned
facts and final scope filter MUST come from the canonical snapshot parser and
its frozen section ownership. An absent, malformed, or report-mismatched
snapshot MUST fail closed.

#### Scenario: Recovery restores a publication without live sections

- **GIVEN** a settled report has a valid immutable snapshot and frozen scope projection
- **AND** its live section, status, and risk rows are absent after recovery
- **WHEN** an authorized caller requests published analytics
- **THEN** the result matches the metrics captured at publication time
- **AND** a caller from another group receives none of those facts

#### Scenario: Mutable ownership drifts after publication

- **GIVEN** a published snapshot freezes a section under group A
- **WHEN** the live author's current reporting group later changes
- **THEN** group A retains the published analytics visibility
- **AND** the mutable user row does not change historical metrics or scope

#### Scenario: A settled snapshot is malformed

- **GIVEN** a report satisfies the published lifecycle floor
- **AND** its persisted publication snapshot is malformed or mismatched
- **WHEN** analytics attempts to read the report
- **THEN** the read fails with a snapshot-integrity error instead of falling back to live rows

### Requirement: Analytics returns the winning frozen period range

The tRPC analytics procedures `trafficLightHistory`, `leadVelocity`, and
`periodComparison` MUST return readonly ISO UTC date pairs `periodStart` and
`periodEnd` from the same winning publication snapshot that supplies their
cells. History periods MUST be these pairs; submission rows MUST carry both
dates alongside leads. Comparison MUST return a pair for each populated side
and null for a missing side. Query inputs MUST retain date-only end labels.
Live report dates and current duration settings MUST NOT replace frozen dates.
Existing SQL admission, frozen ownership, published lifecycle floor, and winner
ordering by publication time, creation time, then report id MUST remain intact.
Old nonempty response shapes MUST fail cache validation and be recomputed.

#### Scenario: A manual range replaces an earlier publication

- **WHEN** two admitted snapshots share a frozen UTC end day and the winning snapshot has a different start
- **THEN** every analytics response uses the winner's two dates and values regardless of row order or non-midnight timestamps
- **AND** mutable report dates and current duration settings do not change the returned dates

#### Scenario: A cached response predates period metadata

- **WHEN** an analytics cache entry contains string history periods, submission labels alone, or comparison rows without period metadata
- **THEN** the entry is rejected and the repository recomputes a valid response

### Requirement: One comparison side represents one frozen period

The `periodComparison` repository MUST group validated SQL-admitted snapshots
for each comparison side by their frozen UTC end day. More than one group MUST
raise the existing publication snapshot integrity error. An empty side MUST
return null metadata and empty cells. Within one group, only the existing
winning snapshot MUST provide both the returned period pair and cells.

#### Scenario: Admitted rows disagree on the frozen end day

- **WHEN** either comparison side contains more than one frozen UTC end-day group
- **THEN** comparison fails with a snapshot integrity error in either row order

#### Scenario: A comparison side has no admitted publication

- **WHEN** one side has no snapshots
- **THEN** its metadata is null and its cells contain no status or risk facts

### Requirement: Analytics communicates scoped publication omissions

`trafficLightHistory`, `periodComparison`, and `leadVelocity` MUST convey omission state from the winning frozen snapshot for each returned period and admitted section scope. Missing legacy metadata MUST mean unknown, not zero. Incomplete risks and decisions MUST NOT enter derived status, risk facts or aggregates; inaccessible section omissions MUST NOT affect the response.

#### Scenario: Filtered report has incomplete and complete risks

- **GIVEN** the winning snapshot includes an admitted section with complete risk facts and a frozen omission count for an incomplete blocked risk
- **WHEN** an authorized analytics query reads that period
- **THEN** its facts and status reflect only complete records and its omission state warns that records were excluded
- **AND** the incomplete risk has not contributed a status floor or aggregate

#### Scenario: Legacy and inaccessible sections

- **WHEN** analytics reads a legacy snapshot without omission metadata or excludes a section outside the caller's scope
- **THEN** legacy omission state is unknown rather than zero
- **AND** the response does not reveal the inaccessible section's omission count or existence

#### Scenario: Republished report wins

- **WHEN** analytics selects a republished report in effect for a period
- **THEN** omission state comes from that winning frozen snapshot and the existing winner and reopened-period rules remain unchanged

### Requirement: Analytics omission scope follows its winning facts

Analytics MUST choose its existing winning snapshot before applying lead and Product filters to omission metadata. Responses MUST retain disclosure even when no complete fact rows remain. No admitted publication means no publication metadata, not a claim of historical zero. Cached responses lacking the new disclosure contract MUST be recomputed.

#### Scenario: Product filter leaves only omissions

- **WHEN** the winning admitted section has one incomplete risk on Product A and no complete facts on A, and history selects A
- **THEN** the returned period has an A-scoped omission notice without inventing a traffic-light row or using another Product's count

#### Scenario: Empty comparison side

- **WHEN** no publication is admitted for one comparison side
- **THEN** that side retains null period metadata and no omission claim about an inaccessible or absent publication

### Requirement: Analytics periods identify their report and history counts weekly open risks

Every `AnalyticsPeriod` returned by `trafficLightHistory`, `leadVelocity` and
`periodComparison` MUST carry `reportId` of the winning admitted snapshot.
`trafficLightHistory` MUST also return `openRisks`, an array parallel to
`periods` with the number of open risks per period, and each history row MUST
carry `riskCounts` parallel to `statuses` with that project's open risks per
period. Counts MUST come only from complete risks of the winning snapshot,
using the same group admission, lead filter and product filter as the statuses;
a foreign group's risks MUST NOT be counted. Response validation MUST reject
arrays whose lengths differ from the period count, and cached responses without
these fields MUST be recomputed.

#### Scenario: History returns report ids and weekly risk counts

- **WHEN** an authorized session reads two published periods with two and one
  complete risks
- **THEN** each period carries the report id of its winning snapshot
- **AND** `openRisks` is `[2, 1]`
- **AND** each row's `riskCounts` has two entries matching its project's risks

#### Scenario: Another group's risks do not leak

- **GIVEN** one published report holds a group-A section without risks and a
  group-B section with a risk
- **WHEN** a group-A head reads `trafficLightHistory`
- **THEN** the weekly open risk count and the project risk counts are zero
- **AND** an admin sees the group-B risk counted once

#### Scenario: Risk arrays have the wrong length

- **WHEN** a history response has `openRisks` or a row's `riskCounts` shorter
  than its `periods`
- **THEN** the schema rejects it

### Requirement: History counts new risks by the records themselves

`trafficLightHistory` MUST return `newRiskCounts` on each project row and
`newRisksWithoutProduct` for the other risks, both parallel to `periods`. A
period without an earlier period in the response MUST be `null`: there is
nothing to compare with. Both MUST use the same winning snapshots, group
admission, lead filter and product filter as the open risk counts, and the
response MUST NOT carry risk texts. Cached responses without these fields MUST
be recomputed.

A risk of a period is new when the previous period holds no risk of the same
product with the same `stableId` or the same text. Texts MUST be compared after
Unicode NFKC normalization, trimming, collapsing whitespace runs to one space
and lower-casing. Matching MUST be one to one, identities before texts, so one
earlier risk explains at most one later risk. Risks without a product form
their own group. Risk records carry no closed state, so every risk of the
previous period takes part.

Known limits: a risk that was reworded and got a new `stableId` counts as new;
a risk absent from the previous period counts as new even if an older period
held it.

#### Scenario: One risk closed and another opened

- **WHEN** one of two risks is gone and a different one appears
- **THEN** the period counts one new risk

#### Scenario: A copied risk has a new identity

- **WHEN** a risk has a new `stableId` and its text differs only by case,
  spacing or Unicode form
- **THEN** it is not new

#### Scenario: The same text twice against one earlier risk

- **WHEN** a period holds two risks with the text of one earlier risk
- **THEN** one of them is new

#### Scenario: A reworded risk with a new identity

- **WHEN** a risk has a new `stableId` and a different wording
- **THEN** it counts as new

#### Scenario: Another product has the same text

- **WHEN** the only earlier risk with that text belongs to another product
- **THEN** the risk is new

#### Scenario: The identity was already there

- **WHEN** the previous period holds a risk with the same `stableId` and product
- **THEN** the risk is not new, whatever its text says now

#### Scenario: Another group's new risks stay hidden

- **WHEN** a session from one group reads history of a report that also holds
  another group's new risk
- **THEN** that risk is absent from every new risk count

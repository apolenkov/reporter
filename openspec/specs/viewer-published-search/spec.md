# viewer-published-search Specification

## Purpose

Define the viewer's published-scoped search: it returns only published content the
viewer can already open (matching report-read visibility) and routes every result
inside the viewer surface, never to the lead or admin surfaces.

## Requirements

### Requirement: Viewer search returns only published content the viewer can see

The system SHALL let a viewer search items, risks, and decisions within reports,
restricting results to **published** reports (`Report.periodStatus = 'published'`)
and to content the viewer can see through the section's **frozen publish-time
author-group ownership** materialized from the validated
`Report.publishedSnapshot` into `PublishedSearchDocument`.
Publication and admin recovery MUST replace that report's complete projection
inside the same database transaction that persists the snapshot. Published
search MUST query the generated `searchTsv` through its GIN index with the
caller's frozen group filter and requested limit; it MUST NOT load snapshots
into API memory or read live `ReportSection`, record, author, or group rows.
Therefore later edits, group moves, or an admin recovery with no live section
graph cannot change the searchable content or its scope. An absent projection
fails closed as no results. Unpublished or reopened content MUST never appear
in search, and a viewer with no group access MUST get an empty result set.
Product (`project`) hits MUST be excluded for the viewer in v1, because a product
has no publish state and its result destination is the admin surface the viewer
cannot reach.

Search visibility is **narrower than the viewer's report read**, by design: under
`viewer-live-status` the viewer reads the current period live with submitted
sections by default; Show all explicitly reveals authorized drafts,
but search stays **published-scoped**. A live submitted or draft record is therefore
**readable before it is searchable**. Search results MUST still route inside the viewer surface
(`/reports/[reportId]`), never to the lead or admin surfaces.

This runs under a dedicated `published` scope; it does not widen the head/admin
`all` scope. A viewer MUST be authorized for `published` only: explicit `mine`
or `all` requests MUST fail before any repository query, even when the viewer
has current group grants. The viewer History UI MUST submit `published`
explicitly rather than rely on the role-agnostic wire schema's `mine` default.

#### Scenario: Viewer searches within accessible, published content

- **GIVEN** a viewer with access to a group that has a published report
- **WHEN** the viewer queries a term matching a published item, risk, or decision
  the viewer can see
- **THEN** the matching published results are returned
- **AND** the search input is rendered on the viewer's `/reports` surface

#### Scenario: Viewer cannot enter live search through another scope

- **GIVEN** a viewer with one or more current group grants
- **WHEN** the viewer calls search with `scope = mine` or `scope = all`
- **THEN** the request is rejected as forbidden
- **AND** the search repository is not called

#### Scenario: A live record is readable but not yet searchable

- **GIVEN** a submitted or draft record in the current (non-published) period that
  the viewer can READ via the Status entry
- **WHEN** the viewer searches for a term matching it
- **THEN** the record is NOT returned by search (search is published-scoped)
- **AND** this read/search divergence is the accepted v1 behavior

#### Scenario: Published content authored outside the viewer's groups is excluded

- **GIVEN** a published item, risk, or decision whose frozen section group is
  outside the viewer's granted group(s)
- **WHEN** the viewer searches for a term matching it
- **THEN** the result is NOT returned
- **AND** search content stays bounded by the publish-time section group (even
  if the author's current group later changes)

#### Scenario: Published search survives recovery without live sections

- **GIVEN** a valid published snapshot has been restored with no corresponding
  live `ReportSection`, item, risk, or decision rows
- **WHEN** a viewer searches for content frozen in a section whose frozen group
  is granted to that viewer
- **THEN** the result returns the frozen record, report, and section identifiers
- **AND** its title and snippet are derived from the frozen record content
- **AND** restore reconstructed the indexed projection from the validated
  snapshot inside the restore transaction

#### Scenario: Live mutations cannot drift published search

- **GIVEN** an immutable published snapshot and a matching live section graph
- **WHEN** live records are edited or deleted, or the section author's current
  reporting group changes
- **THEN** published results, content, anchors, and scope remain unchanged

#### Scenario: Republish replaces the exact indexed corpus

- **GIVEN** a reopened report retains a prior publication projection
- **WHEN** a new publication wins its lifecycle compare-and-set
- **THEN** the old scope and search rows for that report are deleted and the new
  rows are inserted in the same transaction as the new snapshot
- **AND** no stale or duplicate document remains searchable

#### Scenario: Unpublished content is excluded

- **GIVEN** a report period that is not published (`periodStatus` is `open` or
  `reopened`)
- **WHEN** a viewer searches for a term that would match content in it
- **THEN** that content is NOT included in the viewer's results

#### Scenario: Product hits are excluded for the viewer

- **GIVEN** a query that matches a product (`project`) name
- **WHEN** a viewer runs the search
- **THEN** no `project`-type result is returned to the viewer

#### Scenario: Viewer with no group access

- **GIVEN** a viewer with no `ViewerGroupAccess` rows
- **WHEN** the viewer issues any search query
- **THEN** the result set is empty
- **AND** no content from other groups is revealed

#### Scenario: Result routing stays inside the viewer surface

- **GIVEN** a viewer search result for a published report, item, risk, or decision
- **WHEN** the viewer selects that result
- **THEN** navigation targets `/reports/[reportId]` for the published report that
  contains the match
- **AND** it never targets the lead (`/reporter/report/...`) or admin (`/admin...`)
  surfaces

#### Scenario: Viewer search produces no cross-group access to audit

- **GIVEN** viewer search filters by frozen section group ownership and excludes
  `project` hits
- **WHEN** a viewer runs any search
- **THEN** it cannot surface a cross-group product read, so no `scopeAccessed`
  audit event is produced
- **AND** this is a no-op by construction, not an audit gap

### Requirement: Published search orders ties identically before the limit and in the response

Published search SHALL order matching documents by rank descending, then
`createdAt` descending, then record id ascending, and SHALL apply the result
limit after that order. Rows that share a record id SHALL be ordered by report
id and record type ascending so the order is deterministic. The returned list
SHALL be the first N rows of this order, not a re-sorted subset chosen by a
different order.

#### Scenario: A tie straddles the limit

- **GIVEN** a published report with three matching records of equal rank and
  creation time
- **WHEN** a search with limit 2 runs
- **THEN** the two records with the smallest ids are returned, in ascending id order

#### Scenario: The limit covers every tied record

- **GIVEN** the same three records
- **WHEN** a search with limit 3 runs
- **THEN** all three are returned in ascending id order

### Requirement: Shared SearchInput popup relationships resolve to mounted popups

Shared SearchInput MUST emit aria-controls only while its expanded popup is mounted, and that value MUST reference the existing popup ID. When the popup is unmounted, the relation MUST be omitted. The change MUST preserve existing popup identity, aria-expanded, scopes, result contents, debounce and navigation behavior.

#### Scenario: Search popup opens and closes

- **GIVEN** the shared SearchInput initially has no popup
- **WHEN** a valid query opens its popup and Escape later closes it
- **THEN** the expanded control references the mounted popup
- **AND** neither the initial nor escaped collapsed control has a dangling popup reference
- **AND** existing result selection and navigation behavior remain unchanged

### Requirement: Published search communicates scoped omissions

The viewer published search response and History search surface MUST disclose omission state for admitted published reports within the requested search scope, separately from matching hits. Frozen section group access applies to the notice. Legacy snapshots without omission metadata MUST produce unknown rather than zero. Incomplete risk and decision text MUST NOT enter the search projection.

#### Scenario: Omitted risk does not match

- **GIVEN** an admitted publication contains an omitted incomplete risk and a complete risk
- **WHEN** the viewer searches a term found only in the omitted risk
- **THEN** no hit exposes its text, and the search surface warns of scoped omissions rather than implying a complete corpus
- **AND** a matching complete risk remains searchable

#### Scenario: Inaccessible and legacy publications

- **WHEN** a viewer searches across publications including inaccessible sections and a legacy admitted snapshot without omission metadata
- **THEN** inaccessible omission counts and existence are not disclosed
- **AND** the admitted legacy omission state is unknown rather than zero

#### Scenario: Republish replaces omission information

- **WHEN** a reopened report is republished with changed omissions
- **THEN** published search uses the newly frozen scoped omission information and the existing atomic projection replacement rules

#### Scenario: Republish commits during search

- **GIVEN** published search has read matching documents from publication P1
- **WHEN** P2 commits before that search reads omission metadata
- **THEN** the response retains P1 documents and P1 omission totals together
- **AND** a subsequent search returns P2 documents and P2 omission totals together

### Requirement: Published omission lookup stays indexed and hit-independent

Published search MUST obtain omission metadata from a scope-indexed frozen projection replaced atomically with snapshot and search documents, including restore. It MUST NOT load snapshots or mutable sections for disclosure. Corpus scope is admitted published sections before text matching or hit limits; missing legacy metadata is unknown, not zero.

#### Scenario: An omitted-only section has no search documents

- **WHEN** an admitted published section has omissions but no matching indexed document
- **THEN** its frozen omission metadata still contributes to the corpus notice
- **AND** the notice does not claim omitted text matched the query

#### Scenario: Restore without live rows

- **WHEN** recovery restores a valid snapshot and rebuilds its frozen projections without live sections
- **THEN** search disclosure matches the restored metadata, or unknown for legacy absence, without querying live records

# search-contract-precision Specification

## Purpose

Requires search's excludeTypes to omit every named type's result chunk, matching the precision the contract promises.

## Requirements

### Requirement: `excludeTypes` Omits Every Named Type's Result Chunk

The search repository's `search()` method MUST omit the result chunk for
EVERY `SearchHit["type"]` value present in the caller's `excludeTypes`
parameter, not a fixed subset of types. A type present in `excludeTypes`
MUST NOT appear in the returned hits, and MUST NOT consume a slot in the
per-type or overall result limit.

#### Scenario: Excluding a non-`project` type omits its hits

- **WHEN** `search()` is called with `excludeTypes` containing `"item"`
  (or `"risk"`, or `"decision"`)
- **THEN** no hit of that type appears in the result
- **AND** hits of the other, non-excluded types still appear, ranked and
  limited as usual

#### Scenario: Excluding `project` still works as before

- **WHEN** `search()` is called with `excludeTypes` containing `"project"`
- **THEN** no project hit appears in the result, matching existing
  lead/viewer behavior

### Requirement: Ordinary live search excludes incomplete content

Live `mine` and `all` search MUST exclude incomplete risks and decisions before ranking, snippets and limits, including the author's own incomplete rows. Existing role, group and excludeTypes rules MUST remain unchanged. Private draft recovery MUST NOT use ordinary search as its access path.

#### Scenario: Incomplete row would rank first

- **WHEN** an authorized live query matches an incomplete risk before a complete risk
- **THEN** only the complete risk consumes a result slot and neither title nor snippet reveals the incomplete text

### Requirement: Search disclosure describes the authorized corpus

Search responses MUST carry omission metadata separately from hits, including zero-hit results. The corpus MUST use the same authorized scope, lifecycle domain and included record kinds as the query, before text matching and result limits. Published scope uses frozen indexed metadata; live scope uses current rows. The notice MUST NOT assert an omitted row matched the text query.

Hits and omission metadata MUST share one database observation, including when a concurrent save or republication commits between their reads.

#### Scenario: Both incomplete-capable record kinds are excluded

- **WHEN** search excludes both risks and decisions
- **THEN** omission totals are known zero even if the published corpus includes legacy sections without omission metadata

#### Scenario: A save commits between content and omission reads

- **GIVEN** a live search has read matching complete content
- **WHEN** another transaction changes that content and adds an incomplete record before the omission read
- **THEN** the in-flight response contains the original content and original omission totals
- **AND** the next search observes the committed content and new totals together

#### Scenario: Live mine returns no text matches

- **WHEN** a Lead searches `mine` and their accessible search corpus contains two incomplete risks but no complete text matches
- **THEN** the response contains no hits and a known corpus omission count of two risks
- **AND** other authors' counts are absent and excluded record kinds contribute nothing

#### Scenario: No granted groups

- **WHEN** the existing search authorization yields zero groups
- **THEN** both hits and disclosure are empty without querying or revealing inaccessible report existence

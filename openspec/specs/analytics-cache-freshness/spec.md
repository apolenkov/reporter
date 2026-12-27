# analytics-cache-freshness Specification

## Purpose

Keep the analytics read-through cache truthful: cache keys hash nested inputs structurally, every successful publish invalidates the cache, and a failed invalidation never lets a stale in-flight computation write through the generation fence.

## Requirements

### Requirement: analytics cache keys hash nested objects correctly

The analytics service's cache-key hashing function MUST sort object keys at
every nesting level independently, not only at the top level, so that two
structurally-equivalent inputs (including nested objects) always produce the
same cache key, and two inputs differing at any depth always produce
different keys.

#### Scenario: a nested key survives hashing

- **WHEN** two cache-key inputs are deep-equal except that a nested object's
  key ordering differs
- **THEN** the two inputs hash to the same cache key

#### Scenario: a nested value difference changes the hash

- **WHEN** two cache-key inputs are identical except for a nested object
  key's value
- **THEN** the two inputs hash to different cache keys

### Requirement: Every successful publish path invalidates the analytics cache

Every successful report-publish path, including `PeriodService.publishPeriod` and `PublicationService.publishAuto`, MUST invalidate `AnalyticsCache` after the publish commits. `emitPublishSideEffects` MUST require an analytics-cache invalidation dependency; a composition root or caller MUST NOT silently omit it. The next call to `AnalyticsService.trafficLightHistory`, `leadVelocity`, or `periodComparison` after publish MUST recompute against post-publish data rather than serve a cached pre-publish value.

#### Scenario: Automatic publish evicts a cached pre-publish analytics result

- **GIVEN** an analytics query has cached a result before a due report is published
- **WHEN** `PublicationService.publishAuto` successfully publishes that report
- **THEN** the matching analytics cache entries are invalidated
- **AND** the next analytics read recomputes and does not return the cached pre-publish result

#### Scenario: Manual publish evicts a cached pre-publish analytics result

- **GIVEN** an analytics query has cached a result before a report is published
- **WHEN** `PeriodService.publishPeriod` successfully publishes that report
- **THEN** the matching analytics cache entries are invalidated
- **AND** the next analytics read recomputes and does not return the cached pre-publish result

### Requirement: A failed invalidation epoch bump does not let an in-flight computation cache its result

When an analytics cache invalidation runs and its generation increment fails, a
computation in the same API process that started before that invalidation MUST
NOT write its result to the cache. Its caller still receives the computed
value. The invalidation MUST still remove matching cache entries, MUST log and
count the failed increment, and MUST complete without failing its publish or
reopen caller. This guarantee covers computations in the API process that
performed the invalidation. The deployment runs a single API replica, and a
multi-process deployment MUST add a cross-process fence before scaling out.

#### Scenario: Epoch bump failure does not resurrect a pre-invalidation value

- **GIVEN** an analytics computation that started before a publish committed
- **AND** a cached entry that matches the invalidated prefix
- **WHEN** the cache invalidation runs in the same API process and its generation increment fails
- **THEN** the invalidation removes the matching entry, logs and counts the failure, and completes
- **AND** the computation returns its value to its caller without writing it to the cache
- **AND** the next read recomputes and may cache the post-publish value

### Requirement: Cache invalidation preserves its freshness fence

The read-through cache's prefix invalidation MUST remove matching data entries while retaining its own generation metadata. A full-prefix or metadata-matching prefix MUST NOT reset the generation fence used by in-progress computations.

#### Scenario: Full-prefix invalidation preserves metadata

- **WHEN** cache invalidation is requested with an empty prefix
- **THEN** matching data entries are removed
- **AND** the generation metadata retains the advanced generation

#### Scenario: A metadata-matching prefix cannot delete the fence

- **WHEN** invalidation matches both generation metadata and ordinary data keys
- **THEN** the data keys are deleted
- **AND** the generation metadata remains available

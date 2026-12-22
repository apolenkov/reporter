## MODIFIED Requirements

### Requirement: The product card separates live health from own-input completeness

The lead edit-view product card MUST derive its left-edge health live from
the highest covering risk or blocker severity contributed by any stage owner
(blocked > at-risk > on-track). The left edge MUST remain a solid health
signal and MUST NOT read the persisted traffic-light value, so the health
edge and visible risk-derived chips cannot contradict. The current lead's
own-input completeness MUST remain a separate neutral affordance: an exact
N/M counter with a dashed ring while incomplete, with the ring removed or
non-dashed when complete. Head dashboards and slides take
the product status from the single rule of `status-risk-unification`; no surface
reads the stored product traffic light as a status.

#### Scenario: a fresh week with no own statuses set

- **WHEN** the product card renders and the persisted traffic light is
  amber, no covering risk or blocker makes the product amber or blocked,
  and every own stage is unset
- **THEN** the left health edge follows the live risk-derived health and
  remains solid rather than inheriting amber from persisted data
- **AND** the separate completeness affordance shows the incomplete N/M
  state with its dashed ring

#### Scenario: a covering blocker changes product health

- **WHEN** a covering blocker is present for any stage of the product,
  including a stage owned by another lead
- **THEN** the left health edge immediately renders the blocked severity
- **AND** the current lead's own-input completeness remains independent and
  changes only when that lead's own stage input changes

# report-overview-navigation Specification

## Purpose

Make the report overview band and its destinations navigate faithfully: the overview groups by the same scope as the body, every activation repeats its destination action afresh, product overview epochs touch only product-scope accordions, and accordions read ranked Next Week items in rank order.

## Requirements

### Requirement: The report overview follows the active scope

The Report overview band MUST group by the same unit as the report body for the
active scope, so the summary and the body never disagree. In `by product` scope
the overview SHALL be a dense table of contents of content-bearing products, one
link per product. In `by lead` scope the overview SHALL list content-bearing
leads, one link per lead. A lead is treated as "has content" using the SAME
predicate that decides whether the body renders a lead group — any item, risk,
decision, priority, or Needs-Attention — not the narrower current+next+risk count
used for a product card's muted state. The overview heading and explanatory copy
MUST name the unit of the active scope (products vs leads), not a fixed "products"
label. Lead links MUST render in a deterministic order — worst status first
(blocked, then at-risk, then no status, then on-track), ties broken by lead name —
mirroring the status-first order the product overview already uses, so the overview
never reshuffles unpredictably.

#### Scenario: by-lead scope summarizes leads, not products

- **WHEN** the head views the report in `by lead` scope
- **THEN** the overview renders one link per lead that has content (not one per product)
- **AND** the overview heading names leads as the unit, not products

#### Scenario: by-product scope is unchanged

- **WHEN** the head views the report in `by product` scope
- **THEN** the overview renders one link per content-bearing product, and a link activation jumps to that product's accordion (`report-product-<id>`)

#### Scenario: clicking a lead card jumps to that lead's section

- **WHEN** the head is in `by lead` scope and clicks a lead overview link
- **THEN** the page scrolls to that lead's section (anchored at `report-lead-<id>`) and moves focus to the section so a keyboard or screen-reader user lands there too
- **AND** no product accordion is force-expanded by the lead-link click (the lead's product cards keep their own default open/closed state)

#### Scenario: a lead with only decisions still gets a card

- **WHEN** a lead in `by lead` scope authored only decisions (or only priorities, or only a Needs-Attention) and no current/next items or risks
- **THEN** that lead is treated as having content and receives an active overview link (not a muted/empty one), matching the body which renders that lead's group

#### Scenario: lead cards render in a deterministic order

- **WHEN** several leads have content with mixed worst statuses
- **THEN** the lead links render worst-status-first (blocked, then at-risk, then no status, then on-track), with same-status leads ordered by name
- **AND** the order is stable across re-renders (no unpredictable reshuffle)

#### Scenario: a priority-only or needs-attention-only lead still gets a card

- **WHEN** a lead authored only priorities (or only a Needs-Attention) and no items, risks, or decisions
- **THEN** that lead is treated as having content and receives an active overview link, consistent with the body rendering that lead's group

#### Scenario: the viewer inherits the same overview

- **WHEN** the viewer views a report in `by lead` scope through the viewer report surface
- **THEN** the overview groups by lead identically to the head surface, because both render the same scope-adaptive overview component

### Requirement: Every overview activation repeats its destination action

Each activation of an active report overview card MUST be treated as fresh
navigation intent, including consecutive activations of the same card. In
product scope, explicit navigation MUST open the targeted content-bearing
product accordion and scroll it into view. A manual collapse after that
navigation MUST remain in effect through ordinary rerenders, and the next
explicit activation of that product's overview card MUST reopen and scroll it.
The activation MUST NOT reset another product accordion's local disclosure
state.

In lead scope, every activation MUST scroll to and focus the targeted lead
section, including repeated activation of the same lead. Lead navigation MUST
continue to leave product accordion disclosure states unchanged.

#### Scenario: Repeated product navigation follows a manual collapse

- **GIVEN** a user navigated to a content-bearing product from the overview and
  then manually collapsed its accordion
- **WHEN** the user activates the same product overview card again
- **THEN** that product accordion reopens and scrolls into view again
- **AND** unrelated product accordions retain their local disclosure state

#### Scenario: Ordinary rendering preserves a manual collapse

- **GIVEN** a user manually collapsed an overview-targeted product accordion
- **WHEN** the report rerenders without another overview activation for that
  product
- **THEN** the product accordion remains collapsed

#### Scenario: Navigating elsewhere preserves the previous product state

- **GIVEN** overview navigation opened one product and the user either retained
  that state or made an explicit disclosure choice
- **WHEN** the user activates another product overview card
- **THEN** the first product keeps its open or collapsed disclosure state
- **AND** the newly targeted product opens and scrolls into view

#### Scenario: Repeated lead navigation repeats focus and scroll

- **GIVEN** a user already navigated to a lead section from the overview
- **WHEN** the user activates the same lead overview card again
- **THEN** the page scrolls to and focuses that lead section again
- **AND** no product accordion is force-expanded or reset

#### Scenario: Mounted report focus changes after an overview activation

- **GIVEN** an overview activation selected a target on the current report
- **WHEN** the report identity or deep-link product focus changes while the report page stays mounted
- **THEN** the previous overview target and its activation epochs no longer override the current navigation context
- **AND** the fresh deep-link product focus takes effect
- **AND** ordinary rerenders with the same basis preserve the existing activation and manual-disclosure rules

### Requirement: The product accordion MUST read ranked Next Week items in rank order

The product accordion MUST list Next Week items in the same order as Current
Week items: ascending `priorityRank`, items without a rank after ranked items,
ties and unranked items in source order.

#### Scenario: Next Week items carry ranks out of source order

- **GIVEN** a product whose Next Week items arrive as rank 2, unranked, rank 1
- **WHEN** the accordion renders the Next Week section
- **THEN** the items read rank 1, rank 2, unranked

### Requirement: Product overview epochs remain scoped to product disclosure

A retained product overview activation MUST affect product accordions only in product scope. Switching the same report page to lead scope MUST NOT replay a product epoch against co-owner product instances. Lead overview navigation MUST continue to preserve each product instance's default or manually chosen disclosure state. Existing product-scope repeat navigation, author-linked highlighting and instance-local identity MUST remain unchanged.

#### Scenario: Product navigation is retained while switching to lead scope

- **GIVEN** one content-bearing product has contributions from two leads
- **AND** the head activated its product overview card in product scope
- **WHEN** the same report page switches to lead scope without an author deep link
- **THEN** neither lead-scoped product instance is opened by the retained product epoch
- **AND** subsequent lead overview navigation preserves manual product disclosure choices

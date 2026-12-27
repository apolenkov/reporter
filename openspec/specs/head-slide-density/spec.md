## Purpose

The head-role status deck uses the same by-product `SlideArticle` contract as
lead and viewer presentation surfaces. This capability governs head-only deck
chrome around that article: report-context density, representative visual
acceptance, top-carousel navigation, fullscreen exit, exactly-once status, and
the absence of a standalone heading band. Article anatomy, colors, auto-height
behavior, and product-card layout live in `lead-slide-by-product-grid`.

## Requirements

### Requirement: Hosted density selection belongs to report context chrome

The hosted Lead slide density selection MUST remain reversible between Document
and Presentation inside its shared report context toolbar. Standalone Lead decks
MAY retain their local density control. The Head Slides surface MUST use the
Document pagination contract and MUST NOT render a Head density control.

#### Scenario: Head opens Slides

- **WHEN** the Head opens the Slides view
- **THEN** the deck uses Document pagination
- **AND** no `Slide density` control is rendered in the Head context toolbar or deck

#### Scenario: Head switches presentation density

- **WHEN** the Head opens Slides after a previous Head density selection
- **THEN** the deck uses Document pagination
- **AND** no `Slide density` control is rendered in the Head context toolbar or deck

#### Scenario: Lead switches presentation density from report context

- **WHEN** a Lead changes Document to Presentation from the hosted context toolbar
- **THEN** the active deck updates to the selected density without an extra deck row
- **AND** fullscreen behavior remains available through the existing report toolbar control
- **AND** all source record identities remain represented exactly once according to the existing density contract

### Requirement: Head Slides fills the report frame without poster-height waste

The Head slide frame MUST use the full available inline size of its desktop report frame rather than a narrower fixed maximum, and MUST use a tokenized compact minimum block size of `360px` that can grow with its content. The loading skeleton MUST preserve the same frame geometry so switching from loading to settled content does not create a layout jump. This correction MUST not change slide ordering, Document pagination semantics, or source-record identity.

#### Scenario: Head opens Slides at desktop width

- **WHEN** the Head opens Slides with its Document pagination contract
- **THEN** the active slide frame spans the available report content width
- **AND** the frame is at least the shared `360px` minimum while remaining auto-sized for taller content
- **AND** the settled frame preserves the loading frame's width and minimum-height contract

### Requirement: Head carousel exposes edge-aware navigation

The Head slide carousel MUST expose explicitly named Previous and Next buttons, disable Previous on the first slide and Next on the last slide, and keep the selected card visible when selection changes. When selection changes, the strip MUST use smooth scrolling and scroll snapping where motion is enabled, with reduced-motion behavior preserved. Focus visibility MUST be immediate without changing selection. Both visibility adjustments MUST affect only the carousel viewport's horizontal scroll and MUST NOT request document or vertical scrolling. The controls MUST reuse the existing selected-index and slide-order contract without creating duplicate records or slides.

#### Scenario: Head navigates through slide cards

- **WHEN** the Head activates Next or Previous
- **THEN** the selected index changes by one within the existing slide list
- **AND** the newly selected card is visible in the carousel viewport
- **AND** the corresponding edge control becomes disabled only at the first or last slide

#### Scenario: Head tabs across slide cards

- **WHEN** the Head moves focus forward or backward to a partially hidden slide card
- **THEN** the focused card becomes fully visible in the carousel without selecting it

### Requirement: Head slide layout changes receive representative visual acceptance

A layout change governed by `head-slide-density` MUST follow the current design
contract and present same-viewport screenshots for user review before release,
covering one-lead, many-leads, empty-section, dense-decisions, and fullscreen
states.

#### Scenario: a head-slide layout change lands

- **WHEN** a change edits head slide density or layout
- **THEN** it cites the current design contract for the affected decisions
- **AND** screenshots across the listed states are produced for user acceptance
  and tied to the reviewed tree

### Requirement: The head deck navigates via a top carousel

The head status deck MUST present its slides as a horizontal carousel of slide cards above the active slide, NOT as a left sidebar list. The carousel MUST group its slides by the current scope (Product vs Leads) and MUST keep the deck navigable across all slides (selecting a carousel card, plus the existing arrow-key navigation). Selecting a carousel card MUST make that slide the active fullscreen slide. When a single section's slides span multiple paginated pages, each carousel card MUST have a key that is unique per page (id plus page index, not the slide id alone), so pagination never produces a React key collision.

#### Scenario: the head opens the deck with multiple slides

- **WHEN** the head views a report with two or more slides in the current scope
- **THEN** a horizontal carousel of slide cards renders above the active slide
- **AND** there is no left sidebar list
- **AND** selecting a carousel card or pressing the arrow keys changes the
  active slide

#### Scenario: scope drives the carousel slide set

- **WHEN** the head switches the scope between Product and Leads
- **THEN** the carousel re-groups its slide cards to match the selected scope
- **AND** the head still sees every lead's data; the data scope is unchanged by
  the navigation model

#### Scenario: a paginated section produces collision-free carousel keys

- **WHEN** one section's slides span more than one page (the same underlying
  `item.id` repeated across pages with a different page index)
- **THEN** the carousel renders one card per page
- **AND** no two cards share a React key

### Requirement: The active head slide keeps a visible fullscreen exit path

The active head slide MUST reuse the shared fullscreen affordance (`DeckFullscreenOverlay` exit pill and Esc hint) while rendering the same auto-height by-product article governed by `lead-slide-by-product-grid`. The head MUST NOT be trapped in fullscreen without a visible exit path, and arrow-key navigation across slides MUST be preserved. Fullscreen state MUST persist across a slide change triggered by arrow-key navigation or a carousel-card selection — the browser MUST NOT force-exit fullscreen as a side effect of navigating to a different slide.

#### Scenario: the head opens a slide

- **WHEN** the head selects a slide from the carousel
- **THEN** the active slide renders the shared by-product article
- **AND** a visible exit-fullscreen control returns the head to the standard
  view
- **AND** arrow-key navigation across slides remains available

#### Scenario: fullscreen survives arrow-key navigation

- **WHEN** the head is in fullscreen on one slide and presses ArrowRight or
  ArrowLeft to navigate to another slide
- **THEN** fullscreen remains active on the newly active slide
- **AND** the browser does not force-exit fullscreen as a result of the
  navigation

### Requirement: Slide status renders exactly once per slide

The active slide article header MUST render the slide's status exactly once.
The carousel card MAY also render the slide's compact status glyph and word so
the strip is readable without opening a slide; that status MUST come from the
same worst-status signal as the active article header and MUST use the same
status word. No other list card or heading badge may duplicate the focused
slide's status. The product card of a slide that titles one product shows that
product's own status, which is not the status of the slide.

#### Scenario: a slide has a status

- **WHEN** a slide resolves to a Blocked / At risk / On track / No status state
- **THEN** its status pill renders exactly once in the active slide article
- **AND** the carousel card shows the matching compact status glyph and the
  same status word
- **AND** no other badge repeats the status

### Requirement: The head slides deck renders no standalone heading band

The head status deck MUST NOT render its own standalone title/subtitle heading
band; the report shell slides-mode header
(`apps/web/src/features/report-pages/ui/head/head-report-shell.tsx` - the
`Summary report` title plus the department context label) is the single title for
the surface. This mirrors the lead-slides layout: in slides mode the head deck
reads like the lead deck's slides chrome, with no extra heading band above the
carousel and with actions hosted on the report toolbar / header line. The deck
MUST NOT render the `<h1>` "Group Status Slides", the subtitle "Group deck
ordered by review risk before publishing.", or any duplicate report title inside
the deck chrome.

#### Scenario: the head opens the slides deck

- **WHEN** the head views a report in `?mode=slides`
- **THEN** the only report title on the surface is the report shell header
  (`Summary report` plus context label)
- **AND** the deck renders no standalone "Group Status Slides" heading band or
  duplicate subtitle above the carousel

#### Scenario: the head slides chrome mirrors the lead deck

- **WHEN** the head slides surface renders alongside the lead-slides layout as
  the reference
- **THEN** the head deck shows no head-only heading band the lead deck lacks
- **AND** the deck body holds only the carousel and the active fullscreen slide,
  with actions hosted on the report toolbar / header line

### Requirement: Product scope preserves report-wide record provenance

Head Product scope MUST resolve Product identity across all lead sections using
owned and referenced Product metadata. Owned metadata MUST take precedence for
the displayed Product name. A record that references a Product owned in another
section MUST remain on that Product slide with its original author identity.
Status-only Activities MUST retain their contributors.
Product scope MUST preserve original author IDs on rows and priority cards and
show actual contributors in its author legend, including status-only contributors.
Content with no known Product home MUST use one synthetic Shared identity and MUST NOT create
duplicate Shared cards or duplicate counters.

#### Scenario: referenced decision resolves to another section's Product

- **WHEN** one section owns a Product and another section contributes a decision
  that references the same Product
- **THEN** Product scope renders one Product slide containing that decision
- **AND** the contributor and record identities remain intact

#### Scenario: unlinked Activity has status but no records

- **WHEN** a section contributes a status-only Activity with no linked Product
- **THEN** Product scope renders one Shared card for that Activity
- **AND** the section author remains a contributor
- **AND** no duplicate Shared slide, card, or counter is created

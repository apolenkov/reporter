## MODIFIED Requirements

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

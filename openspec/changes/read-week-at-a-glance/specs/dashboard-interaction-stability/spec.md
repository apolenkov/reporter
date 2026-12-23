## ADDED Requirements

### Requirement: Dashboard KPI skeleton preserves the loaded card grid

While the weekly dashboard panel is pending, the KPI loading placeholder SHALL use the same responsive three-card grid and card surface classes as the loaded KPI cards instead of a fixed-height block. It SHALL remain an announced loading status and keep three card slots at wide widths.

#### Scenario: Dashboard KPI cards load on a wide screen

- **WHEN** the pending KPI placeholder is replaced by loaded KPI cards at 1280 CSS pixels
- **THEN** the placeholder and the loaded cards use the same three-column grid and card surface
- **AND** no outer placeholder card shifts the grid

#### Scenario: Dashboard KPI cards load on a phone

- **WHEN** the pending KPI placeholder renders at 390 CSS pixels
- **THEN** it uses the same single-column grid as the loaded cards

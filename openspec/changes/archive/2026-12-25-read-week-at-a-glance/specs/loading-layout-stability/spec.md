## ADDED Requirements

### Requirement: Trends section skeletons mirror the loaded table grid

While a Trends section query is pending, its loading placeholder SHALL render a table with the same sticky first column and data-column geometry as the loaded analytics tables instead of a fixed-height block. It SHALL remain an announced loading status with the reduced-motion-safe animation.

#### Scenario: A Trends section loads on a phone

- **WHEN** a Trends section replaces its placeholder at 390 CSS pixels
- **THEN** the placeholder has a sticky name column and data columns sized by the shared analytics table variables
- **AND** the section remains an announced busy status

#### Scenario: A Trends section loads on a wide screen

- **WHEN** the placeholder is replaced by a loaded table at a desktop width
- **THEN** both use the same table grid and column classes

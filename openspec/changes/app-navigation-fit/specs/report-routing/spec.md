## ADDED Requirements

### Requirement: Every route has its own page title

Every application route MUST set a page title that names the page in the
interface language and ends with the organization name. No two routes may share a
title. The Admin route MUST name its open section. A report page MUST replace the
route title with the period once the report is known and MUST keep it when the
view mode changes. The private print page is exempt.

#### Scenario: A visitor keeps several pages open

- **WHEN** a visitor opens History, Trends and the Admin Users section in three tabs
- **THEN** each browser tab shows a different title

#### Scenario: The view mode changes

- **WHEN** a reader switches an opened report between Report and Slides
- **THEN** the title still names the period of that report

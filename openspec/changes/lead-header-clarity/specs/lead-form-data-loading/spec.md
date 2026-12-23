## ADDED Requirements

### Requirement: Failed slides load explains slides and offers recovery

When the lead slides view cannot load, it MUST show a slides-specific failure state that says the slides
did not load and offers Retry and Open report. The message about a missing section MUST appear only when
the section is actually absent. The failure heading MUST be a level-two heading when the page already
renders its single level-one heading.

#### Scenario: Slides fail to load

- **WHEN** the lead opens Slides and the slides read fails
- **THEN** the page says the slides did not load
- **AND** it offers Retry and Open report
- **AND** the page keeps one level-one heading and the failure title is level two

#### Scenario: The section is absent

- **WHEN** the open week has no section for the lead
- **THEN** the missing-section message is shown instead of a generic load failure

## ADDED Requirements

### Requirement: Anchored lists enter like the shared layers

The search results, the period list and the fill-from-week panel MUST use the
shared layer entrance and grow from the side that touches their trigger. With
`prefers-reduced-motion: reduce` they MUST appear without movement.

#### Scenario: A list opens

- **WHEN** a person opens one of these lists without a motion preference
- **THEN** it plays the theme-defined layer entrance

### Requirement: Editor windows enter like the shared dialog

The record, decision, risk and reopen request windows MUST be drawn by the shared
form dialog, so they take its entrance and lose it with reduced motion.

#### Scenario: An editor window opens

- **WHEN** a person opens one of these windows
- **THEN** it plays the theme-defined layer entrance of the shared dialog

## MODIFIED Requirements

### Requirement: Admin tabs are walked in full once per run

Admin tabs other than Periods and Reopen requests show the same content in every
lifecycle state. A multi-state run MUST walk every admin tab and the PDF page
once, in the first state, and MUST walk only the lifecycle-dependent tabs
(Periods, Reopen requests) in the later states. The report MUST name the state each
admin page was walked in.

#### Scenario: A run covers several states

- **WHEN** a full run covers the states returned and published
- **THEN** admin tabs Users, Groups, Products, Activities, Reminders, Jobs, Actions, AI and Settings are walked once, in returned
- **AND** Periods and Reopen requests are walked in both states

## MODIFIED Requirements

### Requirement: Head desktop headers keep document actions right-aligned

The Head form and slides headers MUST use a stable desktop title/action layout in which the title, status, and department context occupy the flexible left column while `Document actions` occupy the intrinsic right column. A long context label MUST NOT wrap the complete action group onto a new left-aligned row. The acknowledgement control MUST NOT render in the header document-action group; it renders after the report content.

#### Scenario: Publish is unavailable for the active report

- **WHEN** the Head report has no submitted section and the department context is long
- **THEN** the disabled `Nothing to publish` control remains right-aligned in the document-action column
- **AND** the disabled primary continues to expose its publish precondition
- **AND** the acknowledgement control is not in the header document-action group

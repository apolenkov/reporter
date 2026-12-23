## MODIFIED Requirements

### Requirement: The web status token set is complete for the presentation layer

The design-system token block MUST define a named CSS token for every
report-workflow status color the web presentation layer renders, so the status
presentation layer reads a token contract and never falls back to an inline
literal. This set MUST cover the at-risk fill/foreground, the blocked fill/foreground,
the on-track fill/foreground, the at-risk dot, and a `--color-border-subtle` hairline
token for the subtle card/table borders the status surfaces use. A new report-workflow
status color MUST extend this set with a named token rather than introduce a literal.
Every token in the set MUST declare its unchanged light value and a dark value in
one `light-dark()` declaration.

#### Scenario: the presentation layer resolves a status color

- **WHEN** a report-workflow status surface renders an at-risk, blocked, or
  on-track fill, foreground, dot, or subtle border
- **THEN** every one of those colors resolves through a token named in the
  design-system token block
- **AND** no report-workflow status color the presentation layer renders lacks a
  named token
- **AND** the token resolves both its light and dark values through `light-dark()`

#### Scenario: the subtle-border token is defined

- **WHEN** the design-system token block is read
- **THEN** it defines `--color-border-subtle` at `rgba(0,0,0,0.08)` in its light
  half and a dark half in the same `light-dark()` declaration
- **AND** in-scope status surfaces with that exact hairline reference
  `var(--color-border-subtle)`; the `rgba(0,0,0,0.07)` and
  `rgba(0,0,0,0.10)` variants remain separate semantic values

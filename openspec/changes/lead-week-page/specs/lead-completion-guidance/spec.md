## MODIFIED Requirements

### Requirement: Submission explanation stays in normal flow

The editable Lead Report submission explanation MUST stay at the end of content in normal flow. Completion actions MUST share canonical Submit state and handlers in the header, show pending review count, and use Retry only for autosave recovery, not a permanent Save action. No completion rail or bottom Submit card MUST be rendered. The only fixed surface is the phone action bar below 48rem, which MUST NOT cover a focused control or the end of the content.

#### Scenario: The lead scrolls through a long report

- **WHEN** the header actions leave the viewport
- **THEN** no completion rail appears and only the phone action bar reserves space at the bottom
- **AND** the explanation stays at the end of the content scrollport in normal flow

#### Scenario: Continuations await review

- **WHEN** two suggested continuations are unconfirmed
- **THEN** the header completion actions show `2 to review` beside `What to fix` while blocked
- **AND** the end-of-form explanation names the same items and stays in document flow
- **AND** the indicator disappears at zero without adding another banner

### Requirement: Completion layout keeps the content row clear

The Lead Report completion layout MUST give the content scrollport the full row with no action overlay on wide screens. Content focus scrolling MUST use its own scrollport clearance below the sticky week header, and on phones also above the pinned action bar, with the reserved space set in rem. At short viewport heights or high zoom, the layout MUST permit normal document flow instead of trapping content behind the keyboard.

#### Scenario: Keyboard focus passes through the report

- **WHEN** the lead tabs through content
- **THEN** scrolling keeps focused controls visible below the sticky week header and above the phone action bar
- **AND** the form end remains reachable because the scrollport reserves the height of the phone action bar

#### Scenario: A keyboard reduces the visual viewport

- **WHEN** the viewport height is below the layout's short-height breakpoint, including high zoom or an on-screen keyboard
- **THEN** content can flow and scroll in the document instead of a constrained full-height scrollport
- **AND** focused inputs and header completion actions remain reachable

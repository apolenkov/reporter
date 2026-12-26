# lead-week-page Specification

## Purpose

Open the lead's week page on the input: the heading names the week with one
state line, the steps are thin tabs, the cards show two weeks with quiet
records, and rare actions are spelled out in the menu without the phone action
bar covering input or focus.

## Requirements

### Requirement: The lead week page MUST open with the week and one state line

The page where a lead fills a week MUST show the heading `Week of {range}` with previous and next arrows whose targets are at least 44 px, one line with the report state and the deadline under it, and Slides, `More report actions` and Submit beside it. This requirement applies to the lead page instead of the header requirements of `lead-header-clarity` (`Lead report header states one lifecycle line`, `Lead report header shows the deadline and time left`, `Lead overview keeps the first record in the first viewport`, `Report and Slides stay reachable from the wide overview toolbar`, `Period controls stack consistently on narrow report toolbars`); the new rules are the ones in force for the lead page. No report function MUST disappear: rare controls move into `More report actions` or open in place.

#### Scenario: A draft week

- **WHEN** a lead opens an editable draft
- **THEN** one state line carries the save status and the short deadline with its time zone
- **AND** the full deadline with the time zone stays available in accessible text and in `More report actions`

#### Scenario: A report that can no longer be edited

- **WHEN** the report is submitted, published or archived
- **THEN** the state line shows that lifecycle state and the unit cards keep the same look without any write control: `Last week` first, then `This week` and `Next week` side by side, with saved risks and decisions open

### Requirement: The lead week steps MUST be thin tabs

The three steps of the lead page MUST be thin tabs, and this applies instead of the `lead-weekly-v4-flow` step names and primary progression actions and of the `lead-header-clarity` requirement `Lead guided step cards share one height`; the new rules are the ones in force for the lead page. The carry-over, preview and write guarantees of `lead-weekly-v4-flow` remain in force.

#### Scenario: The steps render

- **WHEN** an editable lead opens the page
- **THEN** the tabs are Last week, This and next and Review with no step cards

### Requirement: The lead week cards MUST show two weeks and quiet records

An editable unit card MUST show the unit name, its status as a dot and a word, a count of risks and decisions that opens them in place, `+ Risk` and `+ Decision`, and two columns `This week` and `Next week` with rows and an entry input in each. Priority MUST be quiet text under or beside the record. Green MUST be used only for actions, and the page background MUST be plain, without grid or colour spots.

#### Scenario: A unit with saved risks and decisions

- **WHEN** a unit has two risks and two decisions, all complete
- **THEN** the card states both counts and keeps the records closed until the count is activated
- **AND** an incomplete, new, edited or linked record is open

### Requirement: A mark without its risk MUST be named in plain words

On the lead page a unit marked red or yellow without a matching risk MUST read `Blocked, no reason given` or `At risk, no risk given` beside the status dot.

#### Scenario: A red mark without a blocker

- **WHEN** a unit is marked red and has no blocking risk
- **THEN** the card reads `Blocked, no reason given`

### Requirement: Rare actions MUST be spelled out in the menu

Each action in `More report actions` MUST be one full-width control named by its visible words, at least 44 px tall on a phone; an unavailable action MUST stay focusable and give its reason.

#### Scenario: The lead fills the report from a past one on a phone

- **WHEN** the lead opens `More report actions` and presses the words `Fill from most recent submitted period`
- **THEN** the confirmation for that period opens

### Requirement: The first entry input MUST be near the top

For a draft without banners opened on `This and next`, the first entry input MUST start no lower than 380 px at 1440×900 and 430 px at 360×800.

The page MUST open at its top. The caret MUST be placed in the first entry input only when that input is fully inside the first screen; otherwise the heading takes the focus.

#### Scenario: The page is measured

- **WHEN** the draft is rendered at 1440×900 or 360×800
- **THEN** the first entry input is within the stated height

### Requirement: The phone action bar MUST NOT cover input or focus

Below 48rem the action group MUST be pinned to the bottom with a short save status and Submit, controls MUST be at least 44 px, and the bar MUST NOT cover an entry input or a focused control. Below a viewport height of 32rem it MUST stay in normal flow.

#### Scenario: Keyboard focus reaches the end of the page

- **WHEN** the lead tabs to the last input on a phone
- **THEN** the focused control is fully above the bar

### Requirement: Weekly reports and the head dashboard MUST share the quiet application header

The application MUST show a single-row header with the brand, text links with the active one dark and bold, and the user's name as the menu button. The lead menu MUST offer quick jump, language, theme, sign out, role and department. The quiet header MUST appear on the lead week page, on a single report for a viewer, and on the dashboard and individual reports for heads and admins. Report slides, the viewer report list, trends and the latest-report shortcut MUST keep the standard header.

#### Scenario: Other roles open their weekly reports

- **WHEN** a head, admin or viewer opens an individual report in document mode
- **THEN** the same quiet application header appears

#### Scenario: A head or admin opens the dashboard

- **WHEN** a head or admin opens the dashboard
- **THEN** the quiet application header appears

#### Scenario: The lead opens the menu by name

- **WHEN** the lead activates their name and then closes the menu
- **THEN** focus returns to the name button

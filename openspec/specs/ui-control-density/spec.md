## Purpose

Define responsive control geometry, visible identity, and meaningful-text readability used by the report interface.

## Requirements

### Requirement: Grouped controls share a consistent height

Interactive controls in one horizontal cluster MUST use one shared control
height token. Buttons, selects, inputs, and segmented controls MUST remain
keyboard-focusable and operable.

#### Scenario: a filter or action row renders

- **WHEN** a horizontal cluster contains mixed controls
- **THEN** every control uses the shared height
- **AND** every control remains keyboard-focusable and operable

### Requirement: SDLC connectors align with stage chips

At widths of 64 rem and above, each SDLC connector MUST be vertically centered
on the stage chip box. The chip and connector MUST use one shared height, stage
boxes MUST have equal compact widths that shrink to fit the row, and the pipeline MUST remain on one row. Below 80 rem the chips MUST show the short stage label so no
name is truncated.
Connectors are decorative and MUST be excluded from the accessibility tree and
keyboard navigation.

Below 64 rem, the pipeline MUST use a four-column grid through 48 rem and a
two-column grid below 48 rem, without connector arrows, horizontal scrollers,
or root overflow. Stage controls MUST retain a 44 px touch target.

#### Scenario: stages show assignees

- **WHEN** stage chips include assignee labels at desktop width
- **THEN** the connector midline matches the chip midline
- **AND** assignee height does not shift either alignment

#### Scenario: a compact viewport renders the pipeline

- **WHEN** the viewport is narrower than 64 rem
- **THEN** stages use the prescribed grid and arrows are absent
- **AND** the page has no root horizontal overflow

### Requirement: Compact actions meet the touch target

Below 48 rem, report view-mode segments, the development role-switcher trigger
and menu items, and admin user-row actions MUST each measure at least 44 by 44
CSS pixels. The shared segmented-toggle track MUST preserve child focus
indicators and its compact desktop geometry. Head Report / Slides segments
MUST retain this geometry independently of their labels.

#### Scenario: a phone user changes report view

- **WHEN** Report and Slides segments are visible below 48 rem
- **THEN** each segment is at least 44 by 44 CSS pixels without root overflow

#### Scenario: a phone user operates a user row

- **WHEN** user-row actions are visible below 48 rem
- **THEN** every action is at least 44 by 44 CSS pixels

### Requirement: Meaningful interface text has a readable size and contrast

Meaningful visible text on interactive application screens in `apps/web/src`
and their shared interface components MUST have a computed font size of at
least 12 CSS pixels. This includes user and author identity, metadata, status
labels, counters, stage tags, and legends. The private print/PDF rendering
surface is outside this requirement's scope.
Ordinary meaningful text MUST have a contrast ratio of at least 4.5:1 against
its actual composed background; ancestor opacity and overlays MUST be included
in that measurement. Decorative marks and inactive controls are exempt, but
their persistent explanations MUST remain readable. Text enlargement MUST
NOT introduce clipping, overlapping content, or inaccessible controls.

#### Scenario: A reader inspects secondary report information

- **WHEN** report metadata, initials, status labels, or legends render at 375 or 1440 CSS pixels
- **THEN** meaningful text is at least 12 CSS pixels with at least 4.5:1 contrast
- **AND** no meaningful name is dimmed below the contrast floor merely because its section is empty

### Requirement: Authenticated navigation exposes the signed-in identity on mobile

The shared navigation under `apps/web/src/shared/ui/navigation/` MUST show the
product name as a link to the home page of the role, and next to it the
signed-in user's name and role, from 320 CSS pixels up. The header MAY use the
short form of the name; the full name, role and department MUST be available in
the menu. The role MUST come before the department, so that only the department
is cut when space runs out. Text MUST wrap or shrink without covering another
control.

Below 80 rem the header MUST offer one Menu trigger at its trailing side, a
44 CSS pixel icon control named "Open navigation menu". Its panel MUST open from
the trailing edge, MUST fit the viewport and MUST contain the user's identity,
every page of the role, the language switcher and Sign out, each with a 44 CSS
pixel target. From 80 rem the header MUST show the centered main links, the
language switcher and Sign out instead of the trigger. The breakpoint MUST be
relative to the reader's text size. The pages MUST list the home page of the
role first. The sheet header MUST provide sufficient trailing clearance (such as
right padding) for the close button so that header titles do not underlap the
close control.

#### Scenario: Mobile navigation contains a long user name

- **WHEN** a signed-in visitor with a long display name opens an application page at 320 CSS pixels
- **THEN** the product name, the short name and the role are visible and cover no control
- **AND** the menu shows the full name and offers the pages, the language and Sign out

#### Scenario: A tablet or larger text

- **WHEN** the viewport is 768 or 1024 CSS pixels wide, or 360 CSS pixels wide with text at 130% or 160%
- **THEN** the Menu trigger is offered and the document has no horizontal overflow

#### Scenario: The menu works by touch and by keyboard

- **WHEN** a visitor opens the menu by touch or with Enter and closes it with the close control or Escape
- **THEN** focus moves into the menu and returns to the Menu trigger

#### Scenario: Mobile navigation sheet header does not underlap close button

- **WHEN** the mobile navigation menu opens on a 375 CSS pixel viewport
- **THEN** the header text content remains clear of the absolute close button bounds

### Requirement: Icon-only row actions are labelled and reach the touch target

Icon-only actions in table rows MUST expose an accessible name and tooltip that
identify the row, MUST use the foreground colour (not the muted tone) while
enabled so they do not read as disabled, and MUST grow to the shared
`--touch-target-min` size on coarse pointers.

#### Scenario: Periods table actions on a touch device

- **WHEN** the admin Periods table renders on a `pointer: coarse` device
- **THEN** each action button is at least `--touch-target-min` wide and tall
- **AND** each carries an `aria-label` and `title` naming the action and period

### Requirement: Text sizes come from one scale

The shared theme MUST define exactly seven text sizes: 12, 13, 14, 16, 18, 20 and 24 CSS pixels at the default root size. Application screens in `apps/web/src` and components in `packages/ui/src` MUST take every text size from that scale, and a size class outside it MUST NOT produce CSS. The sign-in wordmark is lettering, not text, and MAY scale with the viewport. The private print/PDF rendering surface keeps its own sizes.

#### Scenario: A contributor uses a size outside the scale

- **WHEN** a component names an arbitrary pixel size or a removed Tailwind size
- **THEN** the typography test reports the file

#### Scenario: Two sizes meet on one shared component

- **WHEN** a caller passes a scale size to a package component that already has another one
- **THEN** only the caller's size remains

### Requirement: Text size follows its role

Record text, notes and comments on report screens MUST use the 14px step or larger. Buttons, text links, field hints and error messages in page content and dialogs MUST use the 13px step or larger. The 12px step is for badges, chips, counters, timestamps and other captions. Rows on the slide canvas MAY use the 13px step, because each row shows at most two lines.

#### Scenario: A lead reads a record and its actions

- **WHEN** a report record renders with its text, actions and status badge
- **THEN** the text is at least 14px, each text action at least 13px and the badge at least 12px

#### Scenario: A field reports an error

- **WHEN** a form field shows an error message
- **THEN** the message is at least 13px

### Requirement: Counters read as one number

Tabular figures MUST be used only where digits line up in the columns of a numeric table. Counters, badges and row numbers MUST use proportional figures, so that a value such as 10 or 11 reads as one number.

#### Scenario: A badge shows a two-digit count

- **WHEN** a badge shows "8 of 10 leads" or "11 products"
- **THEN** its digits keep their proportional spacing

#### Scenario: A numeric table compares periods

- **WHEN** an analytics table shows counts in columns
- **THEN** its digits have equal advance widths

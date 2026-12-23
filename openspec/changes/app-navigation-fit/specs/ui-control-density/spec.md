## MODIFIED Requirements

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

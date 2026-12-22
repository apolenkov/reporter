## ADDED Requirements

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

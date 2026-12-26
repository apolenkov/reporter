# interface-language Specification

## Purpose

Make Russian the primary interface language and English the second one, chosen by an explicit cookie without locale URL segments or browser detection, with typed dictionaries, library formatting of dates, numbers and plurals, a Cyrillic-capable display font, and user-entered text kept verbatim.

## Requirements

### Requirement: Interface language MUST default to Russian and persist only by cookie

The web application SHALL resolve its interface language from the `NEXT_LOCALE`
cookie, accepting only `ru` and `en`, and SHALL fall back to `ru` when the
cookie is absent or holds an unknown value. The browser language MUST NOT be
used for resolution. Routes MUST NOT contain a locale segment.

#### Scenario: First visit without a language cookie

- **WHEN** a visitor opens the application with no `NEXT_LOCALE` cookie and a browser preferring English
- **THEN** the interface renders in Russian
- **AND** the document `html` element has `lang="ru"`

#### Scenario: Unknown language cookie

- **WHEN** the request carries `NEXT_LOCALE=de`
- **THEN** the interface renders in Russian without throwing an error

#### Scenario: Explicit English cookie

- **WHEN** the request carries `NEXT_LOCALE=en`
- **THEN** the interface renders in English
- **AND** the document `html` element has `lang="en"`

### Requirement: The header MUST expose an accessible language switcher that preserves unsaved input

The application header SHALL render a «Русский / English» switcher marked as a
group with an accessible name; below 80 rem the switcher SHALL sit in the header
menu. The accessible name of each choice MUST equal its visible text. Each choice MUST be reachable and operable from
the keyboard and MUST provide a 44 px touch target at a 390 px viewport.
Switching language MUST update the interface and the document `lang` attribute
without losing unsaved input in an open form.

#### Scenario: Switching language with unsaved draft text

- **WHEN** a lead has typed text into a form field without saving and selects the other language in the header or its menu
- **THEN** the visible interface copy switches language
- **AND** the typed text remains in the field unchanged

### Requirement: All translated UI copy MUST live in typed dictionaries

Translated files MUST read user-visible text only from the `ru` and `en`
dictionaries. Dictionary files MUST be split by area and each file MUST be
smaller than 20 KB. The Russian and English dictionaries MUST have identical
keys and identical ICU placeholders, and MUST NOT contain empty strings. An
unknown translation key MUST fail TypeScript compilation. A lint rule MUST
reject hardcoded user-visible text in the translated file scope, and the scope
MUST be an explicit list that can be widened to the whole web application.

#### Scenario: Hardcoded copy in a translated file

- **WHEN** a translated component contains a hardcoded visible string instead of a dictionary key
- **THEN** the lint check fails

#### Scenario: A missing English translation

- **WHEN** a key exists only in the Russian dictionary or its placeholders differ
- **THEN** the dictionary guard test fails

### Requirement: The lead weekly report screen MUST be fully localized

The lead weekly report screen MUST render in the selected language across its
header and menu, three guided steps, buttons, hints, empty states, errors,
toasts, confirmation dialog and accessible names. Dates, numbers and plurals
MUST use the i18n library formatting, including Russian plural forms for 1, 2,
5 and 21. Stored values and user-entered record text MUST NOT be translated.

#### Scenario: Russian plural forms

- **WHEN** the Russian dictionary renders counts 1, 2, 5 and 21
- **THEN** the corresponding Russian plural forms are shown correctly

#### Scenario: User-entered text stays unchanged

- **WHEN** the lead switches the interface language while a record contains Russian or English user text
- **THEN** the record text is displayed verbatim

### Requirement: Display headings MUST use a font with Cyrillic glyphs

The display heading font MUST provide Cyrillic and Latin glyphs so Russian
headings do not fall back to a system font.

#### Scenario: Russian heading renders in the display font

- **WHEN** a heading is rendered in Russian
- **THEN** its font face covers Cyrillic glyphs

### Requirement: Russian counts, dashes and action names read correctly

A Russian message that puts a noun after a number MUST choose the noun form by
that number. A dash MUST be tied to the preceding word with a non-breaking space
in every Russian dictionary file. Server refusals MUST name the AI provider, the
PDF download and opening a period again with the same words as the screens.

#### Scenario: A count ends in one

- **WHEN** a message shows a count or a limit of 21 before a noun
- **THEN** the noun takes the form that agrees with 21

#### Scenario: A dictionary text has a dash

- **WHEN** a Russian dictionary file holds a dash after a word
- **THEN** the space before the dash is non-breaking

### Requirement: An empty week names the next step

A lead with no assigned product or activity cannot add an item. The editable
empty state of this week and of next week MUST then say to ask an admin for an
assignment.

#### Scenario: A lead without assignments opens an empty editable week

- **WHEN** a lead has no products and no activities and an editable week has no items
- **THEN** its empty state says to ask an admin to assign a product or activity

# Design

## Context

`apps/web` is a Next.js App Router application whose routes have no locale
segment. All static copy currently lives inside components. `next-intl` 4.17.3
is already present in the manifest and lockfile.

## Locale resolution without a URL segment

`i18n/request.ts` resolves the request locale on the server: read the
`NEXT_LOCALE` cookie, accept `ru` or `en`, and fall back to `ru` for a missing,
empty or unknown value. The browser `Accept-Language` header and
`navigator.language` are not consulted. The root layout sets `<html lang>` from
the resolved locale and passes the locale and translated messages to the client
provider.

The header switcher writes the cookie, updates the client provider and the
document `lang` attribute in place; it does not navigate or remount the form. A
later server request reads the same cookie. Because the form tree is not
remounted, an unsaved draft input survives the switch.

## Dictionaries and type safety

Messages are split by area under `apps/web/src/i18n/messages/{ru,en}/` with one
JSON file per area and every file below 20 KB. `AppConfig` is augmented with the
locale and message shape so an unknown namespace or key fails `tsc`. A guard
test checks that Russian and English have identical flattened keys, identical
ICU placeholders and no empty strings.

The lint scope is an explicit exported list of translated paths in the ESLint
configuration. Stage 1 lists the translated screen files and shared chrome; a
later stage widens the list to the whole web app without changing the rule.

## Formatting

Dates, numbers and plurals are formatted by `next-intl` (ICU plural rules and
locale-aware date/number formatters). Russian plural forms are verified for
counts 1, 2, 5 and 21. Values stored or exchanged with the API (`Development`,
`at-risk`, `postponed`, ids) are never translated; only their display labels
are resolved from dictionaries. User-authored record text is rendered as-is.

## Fonts

`Fraunces` in `next/font/google` ships only `latin`, `latin-ext` and
`vietnamese` subsets, so Cyrillic headings silently fall back. Literata is a
close warm serif with `cyrillic` and `latin` subsets; it replaces Fraunces as the
display heading font and is loaded through `next/font/google`.

## Load-bearing invariants

- No API, Prisma or period-lifecycle contract changes.
- No locale segment in routes; existing links stay valid.
- Existing lead-form tests keep their assertions and run with the English
  dictionary; a separate Russian run covers carry, entry and preview.
- No lint suppressions are added.

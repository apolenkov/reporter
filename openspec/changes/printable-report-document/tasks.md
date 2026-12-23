## 1. Contract

- [x] 1.1 Delta for `pdf-export-integrity`: week-and-date download filename with
      RFC 6266 ASCII fallback and UTF-8 `filename*`.
- [x] 1.2 Delta for `pdf-renderer-service`: `header.html`/`footer.html` page
      chrome, tagged PDF request, period metadata in the render request.
- [x] 1.3 Delta for `printable-report-document`: organization header, removed
      footer identifier, Onest print font, browser print sheet rules.

## 2. API

- [x] 2.1 Localized report document label and safe Content-Disposition builder
      with tests for Cyrillic, quotes and a line break.
- [x] 2.2 Download handler resolves week dates and locale from the job row and
      sends the attachment filename.
- [x] 2.3 Gotenberg renderer sends localized header/footer HTML files and
      requests tagged PDF output; worker supplies frozen period metadata.

## 3. Web

- [x] 3.1 Print page passes the organization full name to the template header
      and falls back to the former title when settings are unavailable.
- [x] 3.2 Print footer drops the full report identifier; print shell uses the
      product Onest font.
- [x] 3.3 Browser print CSS removes chrome and backgrounds, expands sections,
      hides empty product sections, protects cards/table rows, and adds distinct
      status icons with words.

- [x] 3.4 The lead's own report prints no empty card, opens collapsed cards and
      keeps all weeks on a narrow sheet.

## 4. Verification

- [x] 4.1 `npx openspec validate printable-report-document --strict`.
- [x] 4.2 Targeted API and web vitest runs, API and web typechecks, eslint and
      prettier on changed files.

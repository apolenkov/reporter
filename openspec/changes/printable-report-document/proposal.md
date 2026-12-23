## Why

A PDF report leaves the application as a file people keep and share, yet its
name is a job identifier, its pages have no page numbers and no week, its header
ignores the organization name from settings, and it uses a font the product does
not load. Printing a report or Trends page from the browser keeps the menu,
buttons, page background, collapsed sections, and empty cards, and statuses rely
on colour when printed in black and white.

## What Changes

- The PDF download names the file by week and dates in the requester's locale
  (for example "Отчёт, неделя 52, 21–27 дек 2026.pdf" or "Report, week 52,
  Dec 21–27 2026.pdf") through RFC 6266 `Content-Disposition` with an ASCII
  fallback and a UTF-8 `filename*`.
- Gotenberg receives `header.html` and `footer.html` files: every page shows the
  report week and dates and "page X of Y"; the print template footer no longer
  carries the full report identifier.
- The print template title uses the organization full name from settings and
  keeps the former generic title only while that name is unavailable. The print
  request asks Gotenberg 8.39 for a tagged (accessible) PDF.
- The print template uses the same Onest font already loaded by the product.
- Browser printing on report pages and Trends removes navigation, toolbars,
  buttons, dialogs, toasts and page/card backgrounds, expands accordion content,
  hides empty product sections, keeps cards and table rows from splitting across
  pages, and shows each status by its word and a distinct icon in black and white.

## Non-goals

- No changes to email delivery, artifact access checks, link expiry, or download
  URLs.
- No new font files or font packages.
- No changes to report data, lifecycle rules, or analytics calculations.
- No new report-page controls or editing behaviour.

## Impact

- API PDF export: download handler filename resolution, Gotenberg renderer form
  files and tags, render request carrying period metadata.
- Web print template: header title, footer text, Onest font, tests.
- Web app print stylesheet and report/trends components: print-only attributes,
  status icons, browser print rules.
- OpenSpec: `pdf-export-integrity`, `pdf-renderer-service`, new
  `printable-report-document`.

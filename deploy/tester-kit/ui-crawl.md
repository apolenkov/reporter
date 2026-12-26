# Interface walk

Part of [WeeklyReport test environment](README.md).

## Interface walk

`deploy/tester-kit/walk.ts` walks the stand as four roles (lead, head, viewer,
admin) at widths 1280 and 375 pixels. It clicks the visible safe elements,
returns the page to its original state and records video (one video per role
and width).

The report includes the following items.

- the state change and the response time of every click;
- the console and the network errors (responses with code 400 and above);
- axe and geometry: clipping, overlap, horizontal scrolling;
- screenshots: whole pages and visible changes.

Dangerous actions (delete, publish, submit, archive, reopen and similar) are
skipped in the quick mode, with a reason. The variable
`CRAWL_SAFE='Button name;Another button'` opens other safe scenarios.

```bash
deploy/tester-kit/walk.ts                  # quick mode (--quick): the first level, all roles and widths
deploy/tester-kit/walk.ts --roles lead --widths 375 --max-pages 5
deploy/tester-kit/walk.ts --reset          # return the demo data after the walk
deploy/tester-kit/walk.ts --full           # full mode, see below
deploy/tester-kit/walk.ts --full --states draft,published --roles lead,head --widths 1280
```

The crawler writes `report.md` and `report.json`, with `shots/` and `video/`
next to them. You need `agent-browser` and `ffmpeg`. A quick crawl may change data. Use `--reset` or run `deploy/tester-kit/reset.ts` afterwards. Full mode resets automatically.

**The quick mode** takes about five minutes. The roles run in parallel and
share one request budget: the API admits 200 requests per minute and 5 requests
to `/auth` per minute from one address; the values are set in the code. The
crawler limits itself to 150 tRPC requests and 5 requests to `/auth` per minute, so the
viewer and the admin sign in about a minute later. A 429 response goes into the
report as `rate-limited`: such a run is not trustworthy, repeat it.

### Full mode (`--full`)

The full walk takes a long time and is needed before a release or after large
interface edits. The measurements and the comparison of two runs in a row are
written to the evidence directory;
`node scripts/ui-crawl/compare.ts <run-1> <run-2>` compares the numbers of clicks
and `gone` skips by role and width (when they match, it prints `IDENTICAL` and
exits with code 0).

- **Recursion.** Every surface that opens (a dialog, a menu, a tab, a
  disclosure) is walked down to `--max-depth` (3 by default). Inside a surface
  only new elements are clicked, then the page returns to the parent state;
  the return is accepted only if the page matched the recorded parent.
- **Pages.** For each role and data state there are ready entry points: the
  report with its address and views (`?mode=slides`, `?archive=1`), the
  periods list, the trends, and each admin tab as a separate page. Links from
  these pages are walked one page per family (record identifiers collapse).
- **Repeats.** Identical elements (a table row, a product card) are walked
  with one representative row in full; the rest are skipped with the reason
  `representative-row` or `representative-family`.
- **Data states.** `walk.ts --full` prepares, one after another on the
  stand's synthetic database, a report in the state `draft`, `submitted`,
  `returned`, `published`, `archived`, `closed`, `reopened`
  (`reset.ts --crawl-state <state> --manifest <file>`: a reset through the
  guard script, then a checked readout from the database). In each state the crawler
  first reads pages for the selected roles and widths, then a synthetic walk of the lead
  and the head at 1280. In the first state the admin visits Users, Groups,
  Products, Activities, Periods, Reminders, Reopen, Jobs, Actions, AI and Settings,
  plus the PDF exports page. In later states the admin visits only Periods and
  Reopen because those tabs follow the report lifecycle. `Submit`, `Publish`, `Reopen`, `Approve`,
  `Request changes` run only on a prepared report. A change caught in the
  requests is recorded as the finding `crawl-baseline-mutated`, the page
  reloads and is walked from a new baseline; elements already walked are not
  repeated.
- **Filters and switches.** Drop-down lists, tabs, radio buttons and switches
  are covered pairwise (all value pairs, deterministically); unreachable
  combinations stay in the report with a reason.
- **The report.** In `report.md` and `report.json`: coverage per page
  (found, clicked, skipped by reason, errors), filter coverage, and the
  "element × state" matrix (`P` clicked, `S` skipped, `E` error). Reached
  boundaries (`depth-limit`, `control-limit`) mark a page as `limited`, not as
  complete. An unknown or unsuccessful result is not a success.
- **Reset.** After the walk, including after a failure, the stand returns to
  the demo data (`reset.ts --yes`). While a walk runs, the stand is busy: a
  second run with mutations finds the lock
  `~/.local/state/wr-tester/mutation.lock` and exits with an error. Start it
  again after the first one finishes. The full walk checks
  that the stand uses the `weeklyreport_e2e` database, Redis DB 15 and
  Mailpit, and that the external assistant is off (if not, rebuild the images
  and refresh the stand: `build-images.ts` and `start.ts`).

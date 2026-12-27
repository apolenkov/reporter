# Full run with database and handler analysis (`full-run.ts`)

Part of [WeeklyReport test environment](README.md).

## Full run with database and handler analysis (`full-run.ts`)

This command checks data collection, runs the browser crawl and generates a report. **It resets the test database repeatedly.** Use only disposable demo data.

```bash
deploy/tester-kit/full-run.ts                      # the quick walk + the full walk of the returned state at 1280
deploy/tester-kit/full-run.ts --states all         # all 7 states, about 2 hours (estimate: 7 × 16 minutes)
deploy/tester-kit/full-run.ts --walk-args "--roles lead --max-pages 3"   # a short trial run
```

What happens:

1. The collection is on in `values-tester.yaml`, not in the script:
   `postgres.args` (`pg_stat_statements`, `auto_explain` with
   `log_min_duration=50ms`, JSON, without analyze, the log of every query
   `log_statement=all` into `pgdata/log/wr-run.log`) and
   `api.extraEnv.NODE_V8_COVERAGE` (the `cov` directory of the `pdfdata`
   volume: the volume survives a container restart, which writes coverage
   to disk; `full-run.ts` clears it after the collection). Both chart
   extension points (`postgres.args`, `api.extraEnv`) are empty by default and
   unused in production. `start.ts` applies the values; `full-run.ts` checks
   that the stand runs and that the collection is on, and otherwise starts
   `start.ts` itself with the image deployed right now (the image of this
   commit may not exist in the registry yet); if nothing is deployed,
   `start.ts` takes the default image. Neither `ALTER SYSTEM` nor
   `kubectl patch` remains: after the run the stand is in the state the values
   define. The log of every query is needed to find N+1; its values are
   synthetic.
2. `reset.ts` calls the hooks `WR_PRE_RESET_HOOK` / `WR_POST_RESET_HOOK`:
   before each database cleanup the script collects the API log, the Prometheus
   counters, the V8 coverage and the Postgres statistics, and after the demo
   data loads the statistics are zeroed. This way no segment is lost, and the
   segments do not overlap.
3. `walk.ts --quick` (all roles, 1280 and 375), a 70 s pause under the request
   limit, then `walk.ts --full --states returned --widths 1280`. Then the
   synthetic scenario (point 4) and `dogfood.ts`: the sign-in of four roles,
   the key pages (screenshot, snapshot, console, page errors) and Jev.
   **How to interpret Jev.** Jev (`@jkudish/jev-browser`) is an action model: it drives
   the page and returns steps, not a text verdict. So Jev is not a judge in the
   "usable / not usable" sense, but a second source of signals: clicked
   (should not have, this is a reading page), left the page, got stuck, request
   errors in the console. A signal is a reason to look at the screenshot. The
   page `PASS` is issued only from the page snapshot and the browser errors
   (the script `dogfood.ts`). The agent appends the exploratory walk of the
   `dogfood` skill by hand to `dogfood/dogfood-notes.md`, on top of these
   proofs; it goes into the report section. Without `TYPESAFE_API_KEY`,
   `dogfood.ts` skips Jev by itself (it says so) and issues the `PASS` from the
   snapshot and the errors.
4. **The synthetic scenario** (`scripts/ui-crawl/report/scenario.ts`, output in
   `scenarios/`): on a freshly reset stand, as the admin, the lead and the
   head, it calls the handlers the walker skips as dangerous: creating and
   deleting records, the report lifecycle (returning a section, saving,
   submitting, the plan, the withdrawal, publishing, PDF, archiving,
   reopening), reminders, hints and the AI provider (without an external
   call). These are `/trpc` calls from the page of a signed-in role, not
   clicks; in the report the `via` column says where a successful call came
   from (`ui`, `scenario`). The scenario creates and deletes the records
   itself (new UUIDs), then the stand resets. A step that the guard must
   refuse is marked `refused`. Each procedure that neither the interface nor
   the scenario called gets a reason in the report from
   `scripts/full-run/procedures/reasons.ts` (dev mode, an external call, a
   failed job is needed); a procedure without a reason prints as
   `unclassified`. e2e (`pnpm test:e2e`) does not run on the stand (see
   [why E2E requires dev sign-in](README.md#why-the-stand-has-no-e2e)); `full-run.ts` writes about
   this into `e2e.txt`.
5. Before each reset wipes the database, the pre-reset hook runs
   `explain.ts` on that segment's data: `EXPLAIN (ANALYZE, BUFFERS)` of the
   heaviest queries and a trial index in a transaction that rolls back. It
   writes `segments/explain-<number>.json` and warns if collection fails.
   The analysis ignores the initial segment (`00`) and keeps the richest
   result per statement from the remaining segments.
6. The final `reset.ts --yes`, then `analyze.ts` assembles `report.md` and
   `report.json`.

**Time (a measurement of October 5, 2026, `full-run.ts` without arguments):**
about 24 minutes: turning the collection on 1 minute, the quick walk 5 minutes,
the pause under the limit 70 seconds, the full walk of the `returned` state at
1280 about 16 minutes, the final reset and the analysis 1 minute. The night
mode `--states all` takes 7 times longer than the full walk of one state.

The run directory: `~/.local/state/wr-tester/full-run-<time>/` (`--out` changes
the path): `report.md`, `report.json`, `timings.txt`, `quick/` and `full/` (the
walker's reports, screenshots, video, console and network), `segments/` (api
logs, metrics, coverage, statistics and per-segment plans such as
`explain-01.json`), `logs/` (web, edge, postgres).

How to read procedure coverage: the API writes the lines
`trpc request start` (the procedure, the role) and `trpc request end`
(`status: success` or `error`); a procedure counts as verified only if at least
one call ended successfully. A rejected input or a failed handler means
"called, but not verified". The V8 coverage gives only the number of executed
functions per router file: the build has no source maps, so a procedure name
cannot be restored from it. The source screen comes from the web sources (who
calls the procedure).

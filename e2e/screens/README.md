# Screen shots

One scenario, run by hand against a web app that is already up. It writes
full-page PNGs into `$SHOTS_DIR` (required, absolute) and fails on the first
axe-core violation, so light and dark sets cannot drift apart silently.

Every screen carries `NEXT_LOCALE=ru` against a dev stand; roles sign in through the fixed `/auth/dev-login` address,
and the theme is switched through `NEXT_THEME`.

## Screens

`screen-catalog.ts` is the source of truth:

- `APP_SCREENS` — the 34 product screens: sign-in, auth error and the 404,
  the Reporter week (overview, slides, preview, past and future weeks),
  History and Trends; the Head dashboard (plain, queue filter, risks),
  Status (entry, slides, published), History and PDF exports; the Viewer
  status, report, history and trends; the Admin landing, all ten tabs and
  PDF exports.
- `EMPTY_SCREENS` — the guided empty state of each of the four roles on an
  installation with no group, people, products or period.

Each screen is shot at 320, 390, 768 and 1440 pixels in the light and the
dark theme: `<screen-id>-<width>-<theme>.png`.

## Run

Prerequisites: the services and variables of a browser scenario run
([docs/operations.md](../../docs/operations.md)), with `agent-browser` on the
path and the web app answering at `E2E_BASE_URL`.

34 screens on the stand seeded with `pnpm db:seed:profile full` (published
weeks, mixed product statuses, risks, blockers, decisions, submitted sections).
`node --import tsx prisma/seeds/fixtures/ui-crawl-state.ts returned --manifest
/absolute/path/state.json` seeds the same and returns lead1's section:

```bash
SHOTS_DIR=/absolute/path/out E2E_BASE_URL=http://127.0.0.1:3470 pnpm exec node --import tsx --test --test-concurrency=1 e2e/screens/capture.test.ts
```

Parts and modes (all optional; an unknown value fails the run):

- `SHOT_THEME` — `light`, `dark` or both as a comma list;
- `SHOT_LOCALE` — `ru` (default) or `en` for a spot check of the English wording;
- `SHOT_WIDTHS` — a comma list of 320, 360, 390, 768, 1440. Select 360 explicitly
  for a phone check. The default widths stay unchanged;
- `SHOT_SCREENS` — a comma list of screen ids, to shoot only those again;
- `SHOT_AXE=record` — write violations to `axe-*.txt` in `SHOTS_DIR` instead of
  failing, to shoot an old build. The default is `strict`.

The empty state of the four roles, after a guarded database reset without a
data seed. Only a Viewer can sign in without a reporting group, so add the four
dev-login users and one archived group for the other three. The Reporter is shot
last: their sign-in opens a period.

```bash
SHOT_SCOPE=empty SHOTS_DIR=/absolute/path/out-empty E2E_BASE_URL=http://127.0.0.1:3470 pnpm exec node --import tsx --test --test-concurrency=1 e2e/screens/capture.test.ts
```

Before and after a change: run the same command twice with different
`SHOTS_DIR` values (an old build with `SHOT_AXE=record`); the file names line
up one to one.

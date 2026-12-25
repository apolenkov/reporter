# Screen shots

One scenario, run by hand against a web app that is already up. It writes
full-page PNGs into `$SHOTS_DIR` (required, absolute) and fails on the first
axe-core violation, so light and dark sets cannot drift apart silently.

The app must be the English UI of a dev stand: every screen carries
`NEXT_LOCALE=en`, roles sign in through the fixed `/auth/dev-login` address,
and the theme is switched through `NEXT_THEME`.

## Screens

`screen-catalog.ts` is the source of truth:

- `APP_SCREENS` — the 35 product screens: sign-in, auth error and the 404,
  the Reporter week (overview, slides, preview, past and future weeks),
  History and Trends; the Head dashboard (plain, queue filter, risks),
  Status (entry, slides, published), History and PDF exports; the Viewer
  status, report, history and trends; the Admin landing, all eleven tabs and
  PDF exports.
- `EMPTY_SCREENS` — the guided empty state of each of the four roles on an
  installation with no group, people, products or period.

Each screen is shot at 320, 390, 768 and 1440 pixels in the light and the
dark theme: `<screen-id>-<width>-<theme>.png`.

## Run

Prerequisites: the services and variables of a browser scenario run
([docs/operations.md](../../docs/operations.md)), with `agent-browser` on the
path and the web app answering at `E2E_BASE_URL`.

35 screens on the seeded stand:

```bash
SHOTS_DIR=/absolute/path/out E2E_BASE_URL=http://127.0.0.1:3470 pnpm exec node --import tsx --test --test-concurrency=1 e2e/screens/capture.test.ts
```

The empty state of the four roles, after a guarded database reset without a
data seed (users only, so each role can still sign in):

```bash
SHOT_SCOPE=empty SHOTS_DIR=/absolute/path/out-empty E2E_BASE_URL=http://127.0.0.1:3470 pnpm exec node --import tsx --test --test-concurrency=1 e2e/screens/capture.test.ts
```

Before and after a change: run the same command twice with different
`SHOTS_DIR` values; the axe assertion keeps both sets violation-free and the
file names line up one to one.

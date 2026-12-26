## Why

Some interface feedback still speaks to assistive technology at the wrong time:
calm notes interrupt as urgent alerts, a field-level server refusal appears only
in the dialog footer, slide rows repeat their text in a hover bubble, and
icon-only controls rely on native titles.

## What Changes

- The shared `Alert` is calm (`role="status"`) by default; the destructive
  variant and assistant refusals carry `role="alert"`. Calm assistant outcomes
  keep the status role.
- Icon-only controls replace native `title` hints with the shared
  `HintTooltip`, keeping the accessible name in `aria-label`. Hints show on
  hover and keyboard focus (`:focus-visible`) and on a touch tap unless the
  trigger opens its own menu or sheet; focus returning after a touch does not
  open them. A changing hint keeps the trigger mounted and focused. The theme
  menu and its hint work together from the keyboard.
- Known admin server refusals appear at the field they belong to, marked with
  `aria-invalid` and described by the error text under the field. The general
  failure text in the dialog footer remains the fallback for unattributed
  refusals.
- Slide rows no longer show a hover tooltip that repeats their text and details;
  the row remains a disclosure opened by click or keyboard.

## Non-goals

- No API, schema, persistence or permission changes.
- No new visual direction, animation or third-party dependency.
- No changes to unrelated title hints outside the named icon controls.
- No route-level `loading.tsx` screens: pages already show their own skeletons,
  and a shared `loading.tsx` does not know the slide mode and changes server
  transitions.

## Impact

- Specs: `calm-interface-feedback`.
- Web and shared UI: alerts, hints, admin dialogs and forms, slide rows,
  dictionaries and their tests.

## Remaining work

The meeting row now exposes an edit action. Verify the separate disclosure for readers and the absence of a repeated tooltip. The delta covers the remaining work. The other requirements are in the current specifications.

# ui-foundation-tokens Specification

## Purpose

Keep focus, control boundaries, motion, corners and stacking the same on every screen, so a keyboard user sees where they are and a new component does not invent its own values.

## Requirements

### Requirement: Keyboard focus and control boundaries reach 3:1

The `--color-ring` and `--color-input` tokens in `packages/ui/src/styles/theme.css` MUST each reach a contrast ratio of at least 3:1 against every light surface token a control can sit on. The base stylesheet MUST draw one `:focus-visible` outline from `--color-ring`, and package primitives MUST NOT replace it with a translucent ring. Every bordered `input`, `textarea` and `select` MUST take its resting boundary from `--color-input`, while decorative card and divider borders keep `--color-border`.

#### Scenario: A keyboard user reaches a shared button

- **WHEN** keyboard focus lands on a package `Button`
- **THEN** an opaque outline from `--color-ring` surrounds it with a 2px gap
- **AND** the outline reaches at least 3:1 against the page and card surfaces

#### Scenario: A form field rests without focus

- **WHEN** a bordered text field, text area or select renders without an error
- **THEN** its boundary uses `--color-input` and reaches at least 3:1 against its surface

#### Scenario: Forced colors are active

- **WHEN** the operating system forces a high-contrast palette and focus arrives from the keyboard
- **THEN** the focused control shows a system-coloured outline even where its own style removes the outline

### Requirement: The reminder switch shows its state without relying on hue

The reminder switch in `policy-row.tsx` MUST distinguish on from off by fill and thumb position, MUST keep a boundary of at least 3:1 against the card in both states, and MUST offer a target of at least 44 by 44 CSS pixels.

#### Scenario: An admin scans reminders

- **WHEN** one reminder is on and another is off
- **THEN** the on switch is filled with `--color-brand-accent` and its thumb is at the end
- **AND** the off switch is an outlined track with its thumb at the start

### Requirement: Shared layers enter with motion that respects preference

The package Dialog, Sheet, DropdownMenu, Popover and Tooltip MUST enter with an animation defined in the shared theme. With `prefers-reduced-motion: reduce` they MUST appear without movement. Closing a layer MUST NOT wait for an animation before focus returns.

#### Scenario: A dialog opens

- **WHEN** a user opens a package dialog without a motion preference
- **THEN** its panel and overlay play a theme-defined entrance

#### Scenario: Reduced motion is requested

- **WHEN** the browser reports `prefers-reduced-motion: reduce` and a layer opens
- **THEN** the layer is fully visible at once and does not move

### Requirement: Corner and stacking scales are ordered

Corner tokens MUST increase strictly from `--radius-xs` through `--radius-2xl`. Stacking tokens MUST place dialogs above page-level popovers and overlays, menus above dialogs, tooltips above menus, and toasts above all of them. Every `--color-*`, `--radius-*`, `--layer-*`, `--shadow-*`, `--animate-*` and `--opacity-*` reference in `apps/web/src` and `packages/ui/src` MUST resolve to a defined token.

#### Scenario: A menu opens inside a sheet

- **WHEN** a user opens a package menu from inside a sheet or dialog
- **THEN** the menu is painted above that surface

#### Scenario: A confirmation opens from a popover

- **WHEN** a popover opens a confirmation dialog
- **THEN** the dialog is painted above the popover

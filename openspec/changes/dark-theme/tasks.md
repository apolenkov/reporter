## 1. Specification

- [x] 1.1 Add the `dark-theme` change with proposal, tasks and delta specs; move the theme-switch register item out of `docs/coming-soon.md`.
- [x] 1.2 Validate `dark-theme` with `openspec validate dark-theme --strict`.

## 2. Shared tokens

- [x] 2.1 Author light and dark values in one `light-dark()` token declaration, including shadows, gradients, stage and slide author colors.
- [x] 2.2 Add a contrast test that parses `light-dark()`, composites translucent colors and checks both themes from a real-surface pair list.
- [x] 2.3 Add a token-pair guard for every `--color-*` token except documented always-dark values; teach existing token tests to read the light half.

## 3. Theme choice and layout

- [x] 3.1 Add the shared theme cookie contract next to the locale contract and the web theme configuration, browser reader and provider.
- [x] 3.2 Read the cookie in the root layout and set `data-theme` for light and dark, with light when the cookie is missing or unknown; read it in the browser in `global-error.tsx`.
- [x] 3.3 Build the switcher: a 44px three-button group with a label in the mobile menu and one icon button with a three-item shared menu in the wide header; add ru and en labels.
- [x] 3.4 Add color-scheme rules, a light print override and an always-light print route on screen.
- [x] 3.5 Add behavior tests for the server attribute, garbage cookie, click updates, the switcher and print light rules.

## 4. Remaining literal colors

- [x] 4.1 Move body and paper gradient colors, skeleton shimmer and select chevron onto tokens; make the select arrow follow `--color-muted-foreground`.
- [x] 4.2 Replace stray red, amber and white utility classes in organization, product feedback, the guided weekly flow and the inline text field; keep always-dark brand surfaces and print untouched.
- [x] 4.3 Add the guard test that rejects new raw red, amber, white, black and hex colors outside the named owners.

## 5. Documentation and verification

- [x] 5.1 Add a dark value column and the two-value rule to `docs/design/color.md`.
- [ ] 5.2 Owner screenshots and browser acceptance; the implementation task verifies with targeted Vitest, ESLint, Stylelint, Prettier and TypeScript only.

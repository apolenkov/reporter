## 1. Shared admin loading and error states

- [x] 1.1 Move the shared admin skeleton and query issue into shared UI feedback without breaking the admin imports.
- [x] 1.2 Use the shared skeleton and retryable error block in the active periods list, archive list and stage assignment editor.
- [x] 1.3 Test retry calls the query again and test the loading skeleton is rendered.

## 2. Unsaved input

- [x] 2.1 Disable Save in Settings forms while there are no changes and expose the reason.
- [x] 2.2 Confirm before leaving a Settings section with unsaved input.
- [x] 2.3 Confirm before leaving a dirty AI tab or feature selection.
- [x] 2.4 Keep a reopen response note per request and clear only the answered request after success.
- [x] 2.5 Test each save-disable, confirmation, keep-editing and per-request draft path.
- [x] 2.6 Disable AI Provider and prompt draft Save while unchanged and name the reason, keeping the first-setup and failed-revision provider exceptions.
- [x] 2.7 Treat only real differences as unsaved input in Settings, and allow saving an invalid raw value in the disabled period window so it resets to the saved window.
- [x] 2.8 Compare AI selection confirmation with the resolved selected feature key so choosing the already shown feature does not ask.

## 3. Phone list and table accessibility

- [x] 3.1 Put phone search and the Filters button in one row.
- [x] 3.2 Omit an empty position from a phone user card while keeping the desktop dash from sm up.
- [x] 3.3 Keep the users table header sticky while scrolling inside a bounded height-limited area, without sorting.
- [x] 3.4 Add screen-reader captions to the Failed Jobs and Action Log tables.
- [x] 3.5 Test the responsive header classes, empty position, sticky header and captions.
- [x] 3.6 Return focus to the phone Settings section picker after the discard confirmation closes.

## 4. Checks

- [x] 4.1 Run focused web tests, eslint, typecheck and prettier.
- [x] 4.2 Validate this change with `openspec validate admin-unsaved-and-table-clarity --strict`.

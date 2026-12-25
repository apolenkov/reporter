## 1. Action log server search

- [x] 1.1 Add optional `query` and `failedOnly` to the shared action-log input schema.
- [x] 1.2 Build the Prisma filter and search in the repository and pass it through the service; keep cursor order and response fields unchanged.
- [x] 1.3 Cover filter, search and cursor-with-filter in service and repository tests.

## 2. Action log presentation

- [x] 2.1 Add ru/en dictionaries for operation labels and failure reasons with a generic unknown label; keep raw codes in Details.
- [x] 2.2 Remove the raw target id from the row's second line.
- [x] 2.3 Move search and the failure toggle into the page address and query the server.
- [x] 2.4 Render cards below 640 px with time and status first; remove horizontal scroll and hint.
- [x] 2.5 Distinguish an empty log from a filtered no-match state with a reset action.

## 3. Jobs and PDF recovery

- [x] 3.1 Show localized queue names with failure counts beside the jobs search field.
- [x] 3.2 Add the report week and requester name to the failed-export response without widening access.
- [x] 3.3 Show the report week as a link and the requester name; keep identifiers in Details with copy.

## 4. Feedback, reopen and AI screens

- [x] 4.1 Split the feedback empty state into "no records" and "nothing found" with reset.
- [x] 4.2 Show the capture hint only when the annotation tool is in the build; replace raw palette colors and jargon.
- [x] 4.3 Fix the reopen filter at 320 px with 44 px targets, singular card status labels, shared week formatting and mobile action placement.
- [x] 4.4 Replace the AI status duplicates with one status line and an accessible step strip; remove `01/02`.

## 5. Error toasts and checks

- [x] 5.1 Format admin and PDF-export mutation failures through the shared client error formatter with localized prefixes.
- [x] 5.2 Add tests for the new behavior and run focused web tests, eslint, typecheck and prettier.
- [x] 5.3 Validate this change with `openspec validate admin-console-clarity --strict`.

## 6. Review fixes for the Action Log

- [x] 6.1 Search by actor name on the server with a bounded case-insensitive user lookup and by visible operation label codes from the web client.
- [x] 6.2 Use the shared table primitive, keep header and cell counts equal at every width, and express the narrow threshold in rem.
- [x] 6.3 Reset filters when the address changes without parameters.
- [x] 6.4 Debounce search by 300 ms, keep previous rows and open details while loading, and cap the input at 100 characters.
- [x] 6.5 Align the operation label dictionary with the router mutation type and remove dead search/humanize helpers.

## 7. Review fixes for admin mutation reasons and screens

- [x] 7.1 Show localized rule reasons after the action prefix instead of the invalid-link message.
- [x] 7.2 Remove the unreachable feedback branch, its WithoutTool copy and tests, and stop promising a screenshot.
- [x] 7.3 Include job time in failed-job button names; name job, time and error in removal confirmation and notifications; restore the visible queue caption.
- [x] 7.4 Restore the reopen and lead-form dictionary lines owned by another task.
- [x] 7.5 Restore the AI next-step hint for disabled and superseded states and remove unused next keys.
- [x] 7.6 Show a localized placeholder for an empty requester name instead of failing the failed-export list.
- [x] 7.7 Add tests for each new behavior and run focused checks.

## 8. Organization calendar day

- [x] 8.1 Count relative days and the past-deadline notice on the organization's calendar.
- [x] 8.2 Take "today" for a new reminder policy, a new period and the Trends windows from the organization's calendar, with tests next to midnight.

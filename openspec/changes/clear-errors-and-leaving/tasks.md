## 1. Readable error copy

- [x] 1.1 Translate known server refusals and templates on the client, keeping dates, names and numbers; an
      unknown mutation keeps the action name and an unknown by-code fallback is the neutral refusal
- [x] 1.2 Translate submit-readiness validation issues by code and by known schema message, with a dictionary
      fallback and no raw traffic-light template

## 2. Assistant headings

- [x] 2.1 Lower assistant Markdown headings to start at h3, with a test for `#` and `##`

## 3. Leaving with unsaved input

- [x] 3.1 Replace window.confirm on link navigation with the shared ConfirmationDialog that names the consequences;
      app links use client routing and external links location navigation
- [x] 3.2 Share one unload permission between the editor guard, the overview input provider and autosave, and
      reset it when navigation did not happen; keep beforeunload for closing the tab

## 4. Stepping back from the lead future week

- [x] 4.1 Remove the future-week state from the weekly report page and the shared page states; head and admin keep
      the period navigator
- [x] 4.2 Record the lead route as a non-goal with the server refusal that makes a scheduled week indistinguishable
      from a missing report

## 6. Review fixes

- [x] 6.1 Translate every refusal the API can put in front of a person and hold the list with a table test
- [x] 6.2 Do not ask before an app link when the input is retained across pages
- [x] 6.3 Merge rare dictionary phrases and record the 58 KB dictionary budget

## 5. Verification

- [x] 5.1 Run the touched web tests, eslint, tsc6 and prettier
- [x] 5.2 Validate the change with openspec --strict

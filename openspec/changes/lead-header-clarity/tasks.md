## 1. Lead overview header

- [x] 1.1 One lifecycle state line with the submission or publication date and reopen/read-only suffixes
- [x] 1.2 Deadline and remaining time on the organization's clock, taken from loaded period history
- [x] 1.3 Read-only reason stays available without a visible duplicate
- [x] 1.4 Deadline line only for drafts and returned sections; hidden when the loaded week has none
- [x] 1.5 Submission and publication dates on the organization clock

## 2. Compact first screen

- [x] 2.1 Stage legend collapses under a named button and keeps stage icon names
- [x] 2.2 Remove the duplicate overview heading and excess spacing above the first record
- [x] 2.3 Unit group h3, unit name h4, collapse control after the name in DOM and Tab order

## 3. Guidance and controls

- [x] 3.1 Submit confirmation prioritizes setting unset product or activity statuses, focuses it, lists them
- [x] 3.2 Unavailable period arrows are dimmed as disabled and keep the click explanation in Slides
- [x] 3.3 Report/Slides open on the right of the wide overview toolbar; phone keeps View options
- [x] 3.4 Failed slides load shows the slides state with Retry and Open report and a level-two heading
- [x] 3.5 Sticky week tabs height is part of `--sticky-toolbar-offset`; scroll padding only with a sticky toolbar
- [x] 3.6 Short period date label at phone width keeps the full date as the option accessible name
- [x] 3.7 Absent section keeps the missing-section message in Slides; only load failures offer Retry
- [x] 3.8 Toolbar observes the week tabs element directly without observing `document.body`
- [x] 3.9 Narrow report toolbars put the week selector on its own full-width row and the arrows with the archive switch below, consistently across lead, slides, head and viewer
- [x] 3.10 The slides format toggle uses the shared segmented toolbar height and matches its neighbours
- [x] 3.11 Guided step cards share one height on desktop and keep their badges beside the text when there is room

## 4. Verification

- [x] 4.1 Targeted Vitest, ESLint, tsc and Prettier on changed files
- [x] 4.2 `npx openspec validate lead-header-clarity --strict`

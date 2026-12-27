## 1. Requirements

- [x] 1.1 Specification deltas for `report-says-what-happened`, `head-report-visibility`, `portfolio-content-presence`, `report-card-clarity`, `report-toolbar-layout` and `review-acknowledge-placement`.

## 2. Product sections

- [x] 2.1 Collapsed product row shows blocker, risk or main week outcome; at-risk/blocked without a record says "Reason not stated".
- [x] 2.2 Products sort blocked, at-risk, no status, on track; no-updates products fold into one expandable line.
- [x] 2.3 Product section is an h3 with the button inside; print attributes and print expansion stay intact.

## 3. Portfolio overview

- [ ] 3.1 Overview is a dense table of contents with links to sections; products without updates are not repeated there.
- [x] 3.2 The section-filter sentence is rendered only when the section filter exists.

## 4. Directions

- [x] 4.1 Directions render after products, sort by severity and fold calm empty directions into "No events: N".
- [x] 4.2 Zero counters are hidden; an empty direction has no button; expanding controls carry an arrow and a name starting with visible text.

## 5. Header and publication

- [x] 5.1 Show submissions, reviews and a link for pending returns on live reports. Show publisher, publication date and submissions on published reports.
- [x] 5.2 A published report shows the publication date and optional publisher name through a typed prop.

- [x] 5.3 Publication days in the report header and in history use the organization time zone for every role.

## 6. Headings, titles and acknowledgement

- [ ] 6.1 "Portfolio Overview" is an h2; report, Trends and History tab titles use the shared template.
- [x] 6.2 Acknowledge reads "Mark as read" then "Read" and sits after the report content for every role.

## 7. Verification

- [x] 7.1 `npx openspec validate report-says-what-happened --strict`.
- [x] 7.2 Changed web tests, eslint on changed files, tsc6 and prettier.

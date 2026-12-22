## 1. Requirements

- [x] 1.1 The single rule, the withdrawn clause and the affected capabilities.

## 2. Tests first

- [x] 2.1 One data set gives one answer on the server read models and on every web surface.
- [x] 2.2 Incomplete risk, status left behind by a removed risk, foreign group.
- [x] 2.3 A published week keeps its frozen statuses.

## 3. Implementation

- [x] 3.1 One derivation in `packages/shared`; the two previous functions and the server copy are gone.
- [x] 3.2 Published sections are read as frozen.
- [x] 3.3 The unbacked mark as a note and a separate number on every surface.

## 4. Acceptance

- [ ] 4.1 Root gates and `openspec validate single-product-status --strict`.
- [ ] 4.2 Browser check at 320, 390, 768 and 1440 with axe on synthetic data.
- [x] 4.3 The former and the new rule compared on synthetic data only: two stages, every mark, no risk, one at-risk or blocked risk on one or both stages, complete or not. With the stored status equal to the worst mark, 50 of 112 cases change; none becomes more alarming, 41 carry the note about a mark without a risk, and in 9 a red mark is covered by an at-risk risk. No production data was read.

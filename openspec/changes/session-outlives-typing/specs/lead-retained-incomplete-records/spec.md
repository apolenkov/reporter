## MODIFIED Requirements

### Requirement: Private draft entitlement is consistent across own reads

Incomplete text, identities, comments and current retained-count discovery MUST require current active canonical authoring-role entitlement and exact section authorship on every route. Recovery, reports.getActive, reports.myHistory, leadForm.byPeriod and statusOverview MUST apply this rule using current server facts, not cached session role or section IDs. Existing access to complete history and authorized public omission notices MUST remain unchanged.

#### Scenario: Freshly hydrated demoted author

- **GIVEN** an active former Lead is now a viewer and still owns a section containing complete and incomplete records
- **WHEN** they request recovery, getActive, byPeriod, statusOverview or myHistory for that source
- **THEN** no route returns incomplete text, identities, attached comments or private retained counts or recovery links
- **AND** recovery denies access using its normal inaccessible-source response; mixed existing reads retain only otherwise authorized complete content and public scoped omission notices
- **AND** complete own-history access is not removed merely because authoring entitlement was revoked

#### Scenario: Cached pre-demotion session cannot expose drafts

- **GIVEN** a session or cached response was created while the actor was an entitled author, then demotion commits
- **WHEN** any own-read or recovery route starts a new authorization observation
- **THEN** current server role and active status govern the response even if the session still says lead or carries the old activeReportSectionId
- **AND** no stale server cache serves protected draft data or retained discovery; private client caches are cleared on observed entitlement loss
- **AND** this does not claim to retract text already delivered before demotion

#### Scenario: An open recovery view observes entitlement loss

- **GIVEN** private drafts are already cached and visible in an open recovery view
- **WHEN** the client observes a current session without authoring entitlement, an anonymous session or a different authenticated identity
- **THEN** the old private content is removed from mounted views and private query caches,
  for a change after the first observation by unmounting the page and leaving the document
- **AND** a response from a query started before that observation cannot restore the old private content
- **AND** a private cache already present when a viewer session is first observed receives the same treatment

#### Scenario: Complete history survives demotion of the same actor

- **WHEN** an active author becomes a viewer while ordinary or paginated own-history responses are cached
- **THEN** the document is left and no cached history page or retained-count discovery is left
- **AND** complete history metadata, pagination and authorized public publication-omission notices are read again from the server
- **AND** a different identity or an anonymous session does not inherit the previous actor's own-history cache

#### Scenario: Refreshing an entitled author's group or role preserves private access

- **WHEN** an open tab observes another group or another role for the same active actor,
  also between canonical authoring roles
- **THEN** all typed input and private caches of the tab are dropped
- **AND** this alone does not revoke the actor's access to drafts saved on the server; they
  are not deleted and are read again
- **AND** current server ownership and assignment checks govern subsequent reads and writes

#### Scenario: A renamed group changes nothing

- **WHEN** only the name of the actor's group or of the actor changes
- **THEN** typed input and private caches stay

#### Scenario: Inactive user and stale section pointer

- **WHEN** a user becomes inactive, or a cached activeReportSectionId points to a section not authored by the current actor
- **THEN** all private read and discovery paths deny protected content using current server facts
- **AND** an inactive user remains rejected by normal authentication rather than receiving a complete-content fallback
- **AND** no path provisions a section merely to inspect retained drafts

#### Scenario: Nonauthor leadership is not private entitlement

- **WHEN** an active Head or admin requests another author's section through any own-read, history or recovery route
- **THEN** leadership alone discloses no incomplete text, identities, discussion or private retained counts
- **AND** existing authorized complete reviewer content and scoped public omission notices remain available

#### Scenario: Stage reassignment is not role revocation

- **WHEN** a currently active entitled author loses a Product stage but retains exact source section authorship
- **THEN** all otherwise eligible own-read routes and recovery retain private source access consistently
- **AND** none of those reads grant new write or copy eligibility for the lost stage
- **AND** an open tab of that author still drops its typed input, because a right changed

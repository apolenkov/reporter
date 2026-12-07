# audit-target-coverage Specification

## Purpose

Requires mutation audit rows to capture a target for user-lifecycle and group-product edge mutations, closing gaps in TARGET_ID_KEYS coverage.

## Requirements

### Requirement: Mutation Audit Rows Capture A Target For User-Lifecycle And Group-Product Edge Mutations

`mutationAuditMiddleware`'s target extraction (`TARGET_ID_KEYS`) MUST include
`userId` and `groupId`, so that a
mutation whose input identifies its subject only by `userId` or `groupId`
still produces an audit row with a resolved `target`. Resolution follows the
current ordered key list; `productId` precedes `groupId` for edge mutations.

#### Scenario: User-lifecycle mutations carry a target

- **WHEN** `admin.deactivateUser`, `admin.activateUser`, or
  `admin.deleteUser` is called with `{ userId }`
- **THEN** the resulting audit row's `target` equals that `userId`

#### Scenario: Group-product edge mutations carry a target

- **WHEN** `admin.attachProductToGroup` or `admin.detachProductFromGroup` is
  called with `{ groupId, productId }`
- **THEN** the resulting audit row's `target` is non-undefined, resolved to
  one of the mutation's identifying ids

#### Scenario: Current target precedence remains deterministic

- **WHEN** a mutation whose input carries `sectionId`, `reportId`,
  `periodId`, `projectId`, `leadId`, or bare `id` (and none of the newly
  added keys) is called
- **THEN** its audit row's `target` follows the current ordered key list

### Requirement: Mutation audit target extraction is bounded

Target extraction MUST read at most 8 levels of nesting below the decoded input (an object nested 8 levels down is read, one at 9 is not), MUST visit each object once, and MUST report at most 20 distinct identities in `targets`. When any identity or branch is left out, the audit event MUST carry `truncated: true`. The primary `target` MUST stay the first identity in discovery order, and the durable audit row MUST be unchanged.

#### Scenario: more identities than the cap

- **WHEN** a mutation input names 25 distinct identities
- **THEN** the audit event lists the first 20 in discovery order, `target` is the first, and `truncated` is true

#### Scenario: input within the limits

- **WHEN** a mutation input names 3 identities within 8 levels
- **THEN** the audit event lists all 3 and carries no `truncated` field

#### Scenario: identity at the depth boundary

- **WHEN** an identity sits 8 levels below the input, and another sits 9 levels below
- **THEN** the first is listed and the audit event carries no `truncated` field; the second is not listed and `truncated` is true

#### Scenario: self-referencing input

- **WHEN** the decoded input refers back to one of its own objects
- **THEN** extraction completes, the mutation outcome is preserved, and each object is read once

### Requirement: Mutation log shapes are bounded

The structured mutation log entry MUST describe the decoded input by keys and lengths only, MUST descend at most 5 levels, MUST list at most 50 keys per object, and MUST mark a cut with `…`, a repeated object with `[circular]`, and omitted keys with `+N more`. It MUST NOT contain input values.

#### Scenario: oversized input shape

- **WHEN** a decoded input holds an object with 60 keys nested 7 levels deep
- **THEN** the log lists at most 50 keys per object, descends at most 5 levels, marks omissions, and contains no input values

### Requirement: Organization identity audit captures the committed transition

For successful `admin.updateOrganization`, the structured `admin.organization.update` audit MUST record the identity immediately preceding that committed write and its resulting identity. A failed write MUST NOT emit a successful organization identity event. The existing Organization response DTO and durable UserActionLog allowlist MUST remain unchanged.

#### Scenario: An intervening organization save wins before the delayed write

- **GIVEN** Organization has identity Initial and admin request A is delayed before its atomic update
- **WHEN** admin request B commits identity B, then A commits identity A
- **THEN** A's structured audit records previous identity B and next identity A
- **AND** the response contains only the resulting Organization DTO

#### Scenario: The singleton is absent

- **WHEN** an admin attempts to update a missing Organization singleton
- **THEN** the write fails without creating the singleton or emitting a successful identity audit

### Requirement: Reminder policy save audit reflects the committed operation

A successful `admin.savePolicy` MUST emit `admin.policy.save` with `action: create` only when that save transaction inserted the policy, and `action: update` when it updated an existing policy. The public response MUST remain the validated policy DTO without internal outcome metadata.

#### Scenario: Concurrent saves target one absent policy

- **WHEN** two successful `admin.savePolicy` calls target the same absent policy without an intervening deletion
- **THEN** their dedicated audit events contain exactly one `create` and one `update`
- **AND** both responses contain only policy fields

#### Scenario: A policy is deleted before the save inserts it

- **WHEN** an existing policy is deleted before a pending save transaction inserts its replacement
- **THEN** the successful save audit reports `create`
- **AND** the returned policy describes the committed replacement

### Requirement: Reminder save conflicts do not emit a success audit

`admin.savePolicy` MUST retry a conflicting policy that disappears before it can be locked within a finite bound. If no policy can be secured within that bound, it MUST return `CONFLICT`, roll back the save and emit no successful `admin.policy.save` event. Ordinary persistence failures MUST retain their existing error classification.

#### Scenario: A conflicting row disappears before locking

- **WHEN** a save encounters an existing policy that is deleted before it can lock that row
- **THEN** a subsequent successful insert reports `create`
- **AND** policy and derived-rule changes commit atomically

#### Scenario: Deletion races exhaust the retry bound

- **WHEN** repeated competing deletions prevent the save from securing a policy within its retry bound
- **THEN** the caller receives `CONFLICT`
- **AND** the save commits no policy or rule changes and emits no successful policy-save event

#### Scenario: Rule reconciliation fails

- **WHEN** derived-rule reconciliation fails during a policy save
- **THEN** all policy and rule changes roll back
- **AND** the failure emits no successful policy-save event

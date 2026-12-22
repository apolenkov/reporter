## ADDED Requirements

### Requirement: Deactivating a user requires confirmation

Deactivate in the Admin Users list MUST open the shared confirmation dialog
before `admin.deactivateUser` is called. The dialog MUST show the user's name and
say that the user is signed out immediately, that their reports are kept and that
access can be turned on again. Activation needs no confirmation. The delete
confirmation MUST say that a user with report sections, products or publications
cannot be deleted and should be deactivated instead.

#### Scenario: An administrator deactivates a user

- **WHEN** an administrator activates Deactivate for a user
- **THEN** a confirmation shows that user's name and the consequences, and no mutation has fired
- **AND** confirming calls `admin.deactivateUser` once for that user

#### Scenario: An administrator cancels

- **WHEN** the administrator dismisses the confirmation
- **THEN** no mutation fires, the user stays active and focus returns to that row's Deactivate control

#### Scenario: Deactivation is refused

- **WHEN** the server refuses to deactivate the last active administrator
- **THEN** the dialog stays open with the reason

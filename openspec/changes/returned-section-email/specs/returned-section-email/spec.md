# returned-section-email Specification

## ADDED Requirements

### Requirement: Organization notification setting is opt-in and saves with notification settings

`AppSettings.notifyLeadOnReturnedSection` MUST be a boolean that defaults to `false` in the database. The shared settings schema MUST require it like the other settings, without a default of its own. The Notifications sub-tab of Settings MUST expose a switch with the Russian and English label "Письмо лиду, когда раздел вернули" / "Email the reporter when a section is returned" and one line explaining that the lead receives the period, reason and report link. The switch MUST save together with the notification from-address through `admin.updateSettings` and MUST share the same server-seeded draft, pending lock and unsaved-edit protection as the rest of the form.

#### Scenario: A fresh organization has the setting off

- **WHEN** the settings row is migrated or created without the field and then read
- **THEN** `notifyLeadOnReturnedSection` is `false`

#### Scenario: Settings without the field are refused

- **WHEN** a settings object without `notifyLeadOnReturnedSection` is parsed by the shared schema
- **THEN** the schema refuses it

#### Scenario: An admin enables the letter

- **WHEN** the admin turns on the switch in Settings → Notifications and saves
- **THEN** the mutation sends `notifyLeadOnReturnedSection: true` with the current from-address and the saved state reflects it

#### Scenario: The switch is not lost on navigation

- **WHEN** the admin changes the switch without saving and tries to leave
- **THEN** the existing unsaved-edit protection keeps the change or asks before discarding it

### Requirement: Returned-section letter content

When a section is returned (`changes_requested`) and the setting is on, the lead MUST receive one multipart letter rendered through the shared email layout in the configured `EMAIL_LOCALE`. The letter MUST name the report period, who returned the section, include the whole reviewer reason escaped in HTML and unescaped in the plain-text part, and carry an "Открыть отчёт" / "Open report" button linking to the lead's section report URL. The HTML MUST keep the shared dark-theme, brand-green button and 390 px layout, and the plain-text part MUST include the same link and reason.

#### Scenario: The letter is rendered in Russian

- **WHEN** a Russian letter is rendered for a section returned with a long reason
- **THEN** the HTML and text contain the period, the reviewer name, the complete reason and the section link, and the button reads "Открыть отчёт"

#### Scenario: The reason or names contain HTML

- **WHEN** the reviewer name, lead name, period, reason or brand contains `<`, `>` or `&`
- **THEN** the HTML escapes every occurrence and contains no raw markup, while the plain-text part keeps the original reason

### Requirement: Letter is enqueued after the committed return and never fails the verdict

After a `changes_requested` verdict is committed, the server MUST write the outbox row before answering the reviewer and then attempt to queue the letter through the existing `email-reminder` queue and its retry/backoff, claim and sent/failed lifecycle. A queue or mail failure MUST be logged, MUST NOT cancel the verdict and MUST NOT be returned to the reviewer as an error. The verdict response MUST NOT wait for the queue. A worker MUST skip sending while keeping the verdict intact when the section is already submitted again, when the reviewer's stored verdict is no longer `changes_requested` for the version of the letter, or when any reviewer gave a verdict on a later version, whether or not that verdict has its own outbox row. The verdict MUST be read in the transaction that claims the letter, and a skipped letter's outbox row MUST be removed.

#### Scenario: The queue is unavailable during a verdict

- **WHEN** the verdict commits and the queue add throws
- **THEN** the verdict response is successful and the failure is logged for retry through the existing reminder recovery path

#### Scenario: The queue does not answer during a verdict

- **WHEN** the verdict commits and the queue add neither succeeds nor fails
- **THEN** the reviewer still receives the successful verdict response and the outbox row is already written for the recovery path

#### Scenario: The lead resubmits before the worker sends

- **WHEN** the lead submits the section again before the queued letter is claimed for sending
- **THEN** the worker sends no mail and acknowledges the job without retrying it

#### Scenario: The section is returned again while the earlier letter waits

- **WHEN** the lead resubmits, a reviewer returns the section again and the earlier letter has not been claimed for sending
- **THEN** only the letter with the later reason is sent

#### Scenario: A later return left no letter of its own

- **WHEN** the section is returned again while the setting is off or the lead is deactivated, and both are restored before the earlier letter is claimed
- **THEN** the earlier letter is not sent

#### Scenario: The section is approved after resubmission and becomes a draft again

- **WHEN** the lead resubmits, a reviewer approves the section, the section is taken back to draft and the earlier letter has not been claimed for sending
- **THEN** the earlier letter is not sent and its outbox row is removed

### Requirement: One letter per returned version, new return after resubmission sends again

The outbox MUST deduplicate returned-section letters by the section return identity (`sectionId`, judged section version and reviewer). Repeating the same return request MUST NOT create a second letter. The letter MUST carry the reason stored with the verdict at the moment it is claimed for sending, on the first attempt, on an automatic retry and on a retry from the Jobs tab. A repeated return MUST NOT change a letter that is already claimed for sending or sent, and MUST put a failed letter back in the queue. A new `changes_requested` verdict after the section is saved and submitted again MUST create and send a new letter.

#### Scenario: The same return is requested twice

- **WHEN** the same reviewer repeats `changes_requested` for the same section version
- **THEN** only one outbox row and one email are produced

#### Scenario: The reason changes before the letter is sent

- **WHEN** the same reviewer returns the same section version again with a new reason while the letter is pending
- **THEN** the single letter carries the new reason

#### Scenario: The reason changes between delivery attempts

- **WHEN** a delivery attempt fails, the same reviewer returns the same section version with a new reason and the letter is retried automatically or from the Jobs tab
- **THEN** the retried letter carries the new reason

#### Scenario: The same version is returned again after the letter failed

- **WHEN** the letter has failed for good and the same reviewer returns the same section version with a new reason
- **THEN** the same outbox row is queued again and the letter carries the new reason
- **AND** a lead whose first letter was accepted without a confirmed answer MAY receive a second one, because the new reason matters more than one extra letter

#### Scenario: The reason changes after the letter is sent

- **WHEN** the same reviewer returns the same section version again after the letter was sent
- **THEN** the sent row keeps its reason and no second letter is produced

#### Scenario: A new return follows resubmission

- **WHEN** the lead saves and submits the section again and a reviewer returns the new version
- **THEN** a new outbox row and a new email are produced

### Requirement: Recovery and diagnostics of the letter

The recovery sweep MUST take a waiting letter only when its row has not changed for the whole waiting limit, whatever the age of the row. It MUST check the payload of each letter separately. It MUST NOT queue a letter whose payload is unreadable: it logs the id without the payload, marks the letter failed so that it does not take a place in the next sweep, and continues with the other letters and the rest of the sweep. Mail addresses MUST be removed from the message, the stack and the fields of a delivery error before the error is logged, reported, stored with a letter or a reminder or passed to the queue, and the removal MUST NOT change whether the queue retries the job. The Jobs tab MUST also remove them from the errors of mail jobs that failed earlier.

#### Scenario: One waiting letter has an unreadable payload

- **WHEN** the sweep finds a letter with an unreadable payload beside a readable one
- **THEN** the readable letter is queued again, the sweep finishes, the log names only the id of the unreadable one and that letter is marked failed

#### Scenario: An old letter was queued again a moment ago

- **WHEN** a letter created long ago has just returned to waiting after a repeated return, a retry from the Jobs tab or a failed attempt
- **THEN** the sweep leaves it alone until the waiting limit passes again

#### Scenario: The mail server refuses the recipient

- **WHEN** the mail server answers with an error that quotes the recipient's address
- **THEN** the log, the stored error, the failed job and its stack keep the server's answer without the address

### Requirement: Recipients who must not receive the letter

The letter MUST go to the address the section author has at sending time, and the outbox row MUST record that address. The server MUST NOT queue or send the letter to a lead whose account is deactivated, to a lead without an email address, to a lead who has switched off notifications (`notificationOptOut`), when the reviewer and the lead are the same user, or when the section is already submitted again by sending time. A letter queued before the setting was switched off MUST NOT be sent, and neither MUST a letter whose period is published or archived or whose lead switched notifications off by sending time; a reopened period counts as open.

#### Scenario: The lead's address changes while a letter is queued

- **WHEN** an admin changes the lead's email address before the worker claims the letter, including a retry of a failed one
- **THEN** the letter goes to the new address only

#### Scenario: The setting is switched off while a letter is queued

- **WHEN** an admin switches the setting off before the worker claims a queued letter
- **THEN** no email is sent and the job is acknowledged without a retry

#### Scenario: The period is closed while a letter is queued

- **WHEN** the period is published or archived before the worker claims a queued letter
- **THEN** no email is sent and the job is acknowledged without a retry

#### Scenario: The reviewer returns their own section

- **WHEN** the reviewer id equals the section author id
- **THEN** no outbox row or email is created

#### Scenario: The lead is deactivated or has no address

- **WHEN** the section author is inactive or has no usable email address
- **THEN** no email is sent

#### Scenario: The lead has switched off notifications

- **WHEN** the section lead has `notificationOptOut` on at the verdict or switches it on before the worker claims the queued letter
- **THEN** no outbox row is queued and a letter already waiting is not sent

### Requirement: Returned-section mail is named clearly in the action log

The action-log dictionaries MUST contain a Russian and English name for the returned-section mail action that reads as clearly as the existing operation names, and the recorded action MUST be readable in both interface languages. The success record MUST be written when the letter's outbox row turns `sent`, never when it is only queued, so a letter that failed or was dropped leaves no success behind. The record MUST carry the correlation id of the request that returned the section, or the shared no-context value, and the reviewer role read when creating the letter after the return decision. This role may differ from the role at the time of the decision. A letter stored without a role MUST be recorded without one. A failure to write the record MUST be logged without stopping the letter.

#### Scenario: A queued letter has no success record yet

- **WHEN** a return was answered and its letter waits in the queue or a send attempt failed
- **THEN** the action log holds no returned-section mail record for that letter

#### Scenario: The reviewer's role changes while the letter waits

- **WHEN** the reviewer has the head role at letter creation and changes roles before delivery
- **THEN** the record names the head role

#### Scenario: An admin reads the action log in Russian and English

- **WHEN** the returned-section mail action is shown in the Action Log in either interface language
- **THEN** its name is a clear localized phrase rather than a raw code or a generic fallback

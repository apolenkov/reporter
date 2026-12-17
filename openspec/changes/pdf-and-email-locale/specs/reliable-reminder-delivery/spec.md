## ADDED Requirements

### Requirement: Scheduled reminder and escalation emails respect EMAIL_LOCALE

The API environment configuration MUST accept an optional `EMAIL_LOCALE` variable restricted to `ru` or `en` and reject any other value at startup. When `EMAIL_LOCALE` is omitted, `EmailReminderProcessor` MUST render both deadline reminder and escalation digest emails in `ru`. When `EMAIL_LOCALE` is set to `en`, both handlers MUST render English emails.

#### Scenario: EMAIL_LOCALE=en renders English emails for both reminder kinds

- **GIVEN** `EMAIL_LOCALE=en` in the API environment configuration
- **WHEN** `EmailReminderProcessor` processes a deadline job and an escalation job
- **THEN** both calls to `renderEmail` receive `"en"` and emit English email content

#### Scenario: Invalid EMAIL_LOCALE is rejected at config validation

- **WHEN** `EMAIL_LOCALE` is set to a value other than `ru` or `en`
- **THEN** `envSchema` rejects the configuration

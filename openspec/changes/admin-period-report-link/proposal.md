# Open an incomplete period from its administration row

## Why

On a phone, an administrator can read the submission counter in the Periods list but cannot open that particular report from its week name. Opening a generic report destination may lead to a different week.

## What changes

- Link the existing week name (with the date in its accessible label) of an open period with outstanding expected submissions to its own canonical Head report address.
- Keep the current progress counter, tooltip, period actions and responsive row structure. Do not add a request, a row, a permission or a new report route.

## Impact

Only the Admin Periods list changes. Existing route authorization and the target report's data and actions stay unchanged.

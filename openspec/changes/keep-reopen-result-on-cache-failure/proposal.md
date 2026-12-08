## Why

After reopening commits, a cache error can turn its response into an apparent failure. A retry then finds an already reopened period.

## What Changes

Keep the committed response and report cache failures through the same protected reporting path as publication.

## Impact

Repository and permission checks run in their existing order.

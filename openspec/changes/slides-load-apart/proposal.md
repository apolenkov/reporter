# Slides load apart from the report

## Why

Every report page ships the slide deck and its inline editor, even to a reader who never opens Slides. The route `/reports/[reportId]` came to 902 KB of client JavaScript with a budget of 900 KB.

## What Changes

- The deck of the head and viewer and the deck of the reporter are chunks of their own.
- A report page fetches its deck after the report is on screen, so the switch to Slides does not wait for the network.
- Until the deck arrives, Slides shows the skeleton that it already shows while its data loads.
- A deck that did not arrive leaves the page in place and offers a retry.

## Impact

No screen text, API or data changes. The heaviest route falls to about 870 KB.

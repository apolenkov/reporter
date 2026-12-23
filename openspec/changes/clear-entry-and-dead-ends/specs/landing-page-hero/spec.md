## MODIFIED Requirements

### Requirement: Landing Hero Displays a Tagline from a Curated Set

The landing-page hero section MUST display its tagline from a curated
array of 4–6 product taglines, not from a single hardcoded string. One tagline
is picked at random per page load and MUST NOT change while the page is open.

#### Scenario: Cold visitor loads the landing page

- **WHEN** an unauthenticated visitor first loads the landing page
- **THEN** the hero renders exactly one tagline from the curated array
- **AND** the rendered tagline string is one of the array entries (no hardcoded fallback)

#### Scenario: The page stays open

- **WHEN** the landing page stays open for a minute
- **THEN** the tagline is the same

#### Scenario: Tagline array is empty (defensive)

- **WHEN** the curated array is misconfigured to length 0
- **THEN** the hero either renders a deterministic placeholder or omits the tagline element entirely
- **AND** the page does NOT throw a runtime error

### Requirement: Hero Has No Decorative Pulse Motion

The landing-page hero MUST NOT render a decorative pulse/heartbeat
animation: no animated ECG/heartbeat trace and no breathing-weight
animation on the brand wordmark. The brand wordmark MUST render static.
A static background (gradient base, dot grid) is permitted; it MUST NOT carry
a free-floating rule detached from the hero text stack.

#### Scenario: Hero renders with motion enabled

- **WHEN** a visitor with no reduced-motion preference loads the landing page
- **THEN** the hero shows no animated ECG/heartbeat trace
- **AND** the brand wordmark does not animate its weight or position

#### Scenario: The stylesheet defines no pulse motion

- **WHEN** the landing stylesheet is inspected
- **THEN** it defines no keyframes for the heartbeat sweep or wordmark breathing
- **AND** no element references heartbeat or wordmark-breathing animations

## REMOVED Requirements

### Requirement: Tagline Rotation Animates Without Layout Shift

**Reason**: The tagline no longer rotates, so there is no transition to animate.
**Migration**: None. The hero still reserves two lines for the tagline.

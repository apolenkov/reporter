## MODIFIED Requirements

### Requirement: Slide summaries cover every visible own record

The counts, readiness and urgency of a product MUST use the same records as its
slides. Records parented to an Activity MUST contribute exactly once, just like
Product-parented records, in the Activity's Product or in Shared content. Activity
status and risks MUST NOT change the derived health of a linked Product.

#### Scenario: Activity rows appear in the grid

- **WHEN** an Activity has current work, a risk, a decision, and a ranked item
- **THEN** every record appears in the matching column of its product
- **AND** the counts include every visible record exactly once

#### Scenario: Activity risk is blocked

- **WHEN** a blocked risk is parented to an Activity
- **THEN** the slide shows the blocked status
- **AND** no linked Product's derived health changes because of the Activity risk

## REMOVED Requirements

### Requirement: Header summarizes the owner's period

**Reason**: A slide is about one product, so the owner title, the priority count and the on-track ratio are gone.

**Migration**: See `meeting-slide-layout`, "The slide header names the product once with whole-product counts".

### Requirement: Priority strip shows all ranked items

**Reason**: The strip repeated records of the columns. The rank now stands at the record.

**Migration**: See `meeting-slide-layout`, "Slide columns start with blockers and risks".

### Requirement: Legend names contributors with their roles

**Reason**: Authors are named beside their records.

**Migration**: See `meeting-slide-layout`, "Slide columns start with blockers and risks".

### Requirement: Header counter labels match their counts

**Reason**: The header counts current records, risks and blockers with plural forms of both languages.

**Migration**: See `meeting-slide-layout`, "The slide header names the product once with whole-product counts".

### Requirement: Footer legend explains record statuses

**Reason**: The slide has no legend; states have hidden text and paper prints status words.

**Migration**: See `meeting-slide-layout`, "Slide columns start with blockers and risks".

### Requirement: Single-product slide omits repeated product name

**Reason**: Every slide holds one product and names it once.

**Migration**: See `meeting-slide-layout`, "The slide header names the product once with whole-product counts".

import { z } from "zod";

import {
  decisionReadModelSchema,
  itemReadModelSchema,
  riskReadModelSchema,
  sectionRecords,
} from "./record-omission-disclosure/section-record.schema.js";

const publishedRecordIdentitySchema = {
  id: z.uuid(),
  stableId: z.uuid(),
};

/** Use inside a section with its frozen catalogue, never on isolated records. */
export const recordsInPublication = {
  item: sectionRecords.item.safeExtend(publishedRecordIdentitySchema).readonly(),
  risk: sectionRecords.risk.safeExtend(publishedRecordIdentitySchema).readonly(),
  decision: sectionRecords.decision.safeExtend(publishedRecordIdentitySchema).readonly(),
  sharedItem: sectionRecords.sharedItem.safeExtend(publishedRecordIdentitySchema).readonly(),
  sharedRisk: sectionRecords.sharedRisk.safeExtend(publishedRecordIdentitySchema).readonly(),
  sharedDecision: sectionRecords.sharedDecision
    .safeExtend(publishedRecordIdentitySchema)
    .readonly(),
};

/** Published item with immutable row and lineage identities. */
export const publishedItemReadModelSchema = itemReadModelSchema
  .unwrap()
  .safeExtend(publishedRecordIdentitySchema)
  .readonly();

/** Published risk with immutable row and lineage identities. */
export const publishedRiskReadModelSchema = riskReadModelSchema
  .unwrap()
  .safeExtend(publishedRecordIdentitySchema)
  .readonly();

/** Published decision with immutable row and lineage identities. */
export const publishedDecisionReadModelSchema = decisionReadModelSchema
  .unwrap()
  .safeExtend(publishedRecordIdentitySchema)
  .readonly();

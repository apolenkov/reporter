import { z } from "zod";

import { reportSectionReadModelObjectSchema } from "./record-omission-disclosure/section.schema.js";
import { sectionRecords } from "./record-omission-disclosure/section-record.schema.js";
import { addSectionStageIssues } from "./record-omission-disclosure/section-stage-ownership.js";

/**
 * A section as its own author reads it: risks and decisions may still miss
 * their details. Every other reader gets `reportSectionReadModelSchema`, which
 * rejects a missing detail, so an incomplete record cannot leave this shape by
 * accident.
 */
export const authorReportSectionReadModelSchema = reportSectionReadModelObjectSchema
  .extend({
    risks: z.array(sectionRecords.draftRisk.readonly()).readonly(),
    decisions: z.array(sectionRecords.draftDecision.readonly()).readonly(),
  })
  .superRefine(addSectionStageIssues)
  .readonly();

/** Author-private section state; risk and decision details may be null. */
export type AuthorReportSectionReadModel = z.infer<typeof authorReportSectionReadModelSchema>;

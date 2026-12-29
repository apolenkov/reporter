import { z } from "zod";

import { roleSchema } from "../../auth/auth.js";
import {
  reportSectionStatusSchema,
  trafficLightStatusSchema,
} from "../../primitives/report-primitives.schema.js";
import { sectionReviewViewSchema } from "../../review/review.schema.js";
import {
  addDeletionIntentIssues,
  deletedIncompleteRecordsField,
} from "../incomplete-record-deletion.schema.js";
import { recordsInPublication } from "../published-section-record.schema.js";
import { recordOmissionSchema } from "./record-omission.schema.js";
import {
  activityStatusInputSchema,
  linkedProductSchema,
  projectStatusInputSchema,
  sectionActivitySchema,
  sectionRecords,
  sectionWrites,
  sharedDecisionReadModelSchema,
  sharedItemReadModelSchema,
  sharedRiskReadModelSchema,
  stageStatusInputSchema,
} from "./section-record.schema.js";
import { addSectionStageIssues } from "./section-stage-ownership.js";

export {
  decisionInputSchema,
  decisionReadModelSchema,
  decisionWriteSchema,
  itemInputSchema,
  itemReadModelSchema,
  itemWriteSchema,
  linkedProductSchema,
  MAX_ACTIVITY_NAME_LENGTH,
  projectStatusInputSchema,
  riskInputSchema,
  riskReadModelSchema,
  riskWriteSchema,
  sharedItemReadModelSchema,
} from "./section-record.schema.js";

/** Maximum number of records accepted for any one section-save collection. */
export const MAX_RECORDS_PER_SECTION_SAVE = 100;

/** Fields of a draft save before the deletion-intent rule is attached. */
export const draftSaveObjectSchema = z.object({
  reportSectionId: z.uuid(),
  // Optimistic-concurrency expected version: the row revision the client
  // loaded. The repository compare-and-sets on it and 409s a stale write.
  version: z.number().int().min(1),
  status: z.literal("draft").default("draft"),
  projectStatuses: z.array(projectStatusInputSchema).max(MAX_RECORDS_PER_SECTION_SAVE).readonly(),
  stageStatuses: z
    .array(stageStatusInputSchema)
    .max(MAX_RECORDS_PER_SECTION_SAVE)
    .readonly()
    .default([]),
  // Activity-status slice beside projectStatuses.
  activityStatuses: z
    .array(activityStatusInputSchema)
    .max(MAX_RECORDS_PER_SECTION_SAVE)
    .readonly()
    .default([]),
  items: z.array(sectionWrites.itemWriteSchema).max(MAX_RECORDS_PER_SECTION_SAVE).readonly(),
  risks: z.array(sectionWrites.riskWriteSchema).max(MAX_RECORDS_PER_SECTION_SAVE).readonly(),
  decisions: z
    .array(sectionWrites.decisionWriteSchema)
    .max(MAX_RECORDS_PER_SECTION_SAVE)
    .readonly(),
  deletedIncompleteRecords: deletedIncompleteRecordsField,
});

/** Accepts the complete editable state persisted by a section draft save. */
export const draftSaveSchema = draftSaveObjectSchema
  .superRefine(addDeletionIntentIssues)
  .readonly();

/** Accepts a complete section submission with required status confirmations. */
export const submitSectionSchema = draftSaveObjectSchema
  .extend({
    confirmed: z.literal(true),
    // May be empty for activity-only sections; omitted activities need server-side checks.
    projectStatuses: z
      .array(
        projectStatusInputSchema.unwrap().extend({
          status: trafficLightStatusSchema,
        }),
      )
      .max(MAX_RECORDS_PER_SECTION_SAVE)
      .readonly(),
    activityStatuses: z
      .array(
        activityStatusInputSchema.unwrap().extend({
          status: trafficLightStatusSchema,
        }),
      )
      .max(MAX_RECORDS_PER_SECTION_SAVE)
      .readonly()
      .default([]),
  })
  .superRefine(addDeletionIntentIssues)
  .readonly();

// Display-only stage grid metadata; saveSection writes status only from ownedStages.
const stageSetEntryObjectSchema = z.object({
  stageId: z.uuid(),
  stageName: z.string().min(1),
  sortOrder: z.number().int().min(0),
});

/** Describes one stage displayed in a product's read-only stage grid. */
const stageSetEntrySchema = stageSetEntryObjectSchema.readonly();

// Author's StageAssignment rows for this product; empty means no stake.
/** Describes a stage assigned to the section author for one product. */
const ownedStageSchema = stageSetEntryObjectSchema
  .extend({
    status: trafficLightStatusSchema.nullable().optional(),
    // The stage status readers saw when the week was published. Absent on live
    // sections and on snapshots stored before the field existed.
    frozenStatus: trafficLightStatusSchema.nullable().optional(),
  })
  .readonly();

const projectReadModelObjectSchema = z.object({
  projectId: z.uuid(),
  projectName: z.string().min(1),
  trafficLight: trafficLightStatusSchema.nullable(),
  // Author-owned stages; an empty array means no stake.
  ownedStages: z.array(ownedStageSchema).readonly().default([]),
  // All assigned stages on the product (read-only grid).
  stageSet: z.array(stageSetEntrySchema).readonly().default([]),
  // Frozen owner group for published cross-group decisions; null is never cross-group.
  ownerGroupId: z.uuid().nullable().default(null),
});

/** Describes an author-visible product and its reporting-stage context. */
const projectReadModelSchema = projectReadModelObjectSchema
  .extend({
    // A frozen projectName may be the weekly title. Older publications can lack the original.
    catalogName: sectionActivitySchema.unwrap().shape.catalogName,
    titleOverride: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    jiraAccounts: z.array(z.string()).readonly().optional(),
    linkedProducts: z.array(linkedProductSchema).readonly().optional(),
    alarmFloor: trafficLightStatusSchema.nullable().optional(),
    reportedStatus: trafficLightStatusSchema.nullable().optional(),
  })
  .readonly();

const publishedProjectReadModelSchema = projectReadModelSchema
  .unwrap()
  .extend({
    stageSet: z.array(stageSetEntrySchema).readonly(),
  })
  .readonly();

// Older publications stored only the mark readers saw. An explicit null
// already represents a frozen decision and must survive later reads.
const publishedActivitySchema = sectionActivitySchema
  .unwrap()
  .extend({ derivedStatus: trafficLightStatusSchema.nullable().optional() })
  .transform(({ derivedStatus, ...activity }) => ({
    ...activity,
    derivedStatus: derivedStatus === undefined ? activity.status : derivedStatus,
  }))
  .readonly();

// Name-only for products outside author-owned projects — not in `projects` (avoids write leakage).
/** Identifies a product referenced by records outside the author's products. */
const referencedProjectSchema = z
  .object({
    projectId: z.uuid(),
    projectName: z.string().min(1),
  })
  .readonly();

/** Section read-model fields shared by the complete and author-private reads. */
export const reportSectionReadModelObjectSchema = z.object({
  reportSectionId: z.uuid(),
  reportId: z.uuid(),
  authorId: z.uuid(),
  authorName: z.string().min(1),
  authorRole: roleSchema,
  // Optimistic concurrency: client echoes this; repository bumps on each write.
  version: z.number().int().min(1),
  status: reportSectionStatusSchema,
  submittedAt: z.coerce.date().nullable(),
  // True when submitted after deadline.
  late: z.boolean().default(false),
  projects: z.array(projectReadModelSchema).readonly(),
  // Extra product names outside author-owned projects.
  referencedProjects: z.array(referencedProjectSchema).readonly().default([]),
  items: z.array(sectionRecords.item.readonly()).readonly(),
  risks: z.array(sectionRecords.risk.readonly()).readonly(),
  decisions: z.array(sectionRecords.decision.readonly()).readonly(),
  activities: z.array(sectionActivitySchema).readonly().default([]),
  // Read-only verdicts; isCurrent means judgedVersion === version.
  reviews: z.array(sectionReviewViewSchema.readonly()).readonly().default([]),
  // Live weekly-report UI hints only — server re-derives group for mutations.
  groupId: z.uuid().nullable().optional(),
  groupName: z.string().min(1).nullable().optional(),
  canReview: z.boolean().optional(),
  // Set on sections frozen by a publication: their product statuses are shown
  // as published, never derived again.
  statusesFrozen: z.boolean().optional(),
});

/** Describes the complete section state returned to report clients. */
export const reportSectionReadModelSchema = reportSectionReadModelObjectSchema
  .superRefine(addSectionStageIssues)
  .readonly();

const sharedReportSectionReadModelObjectSchema = reportSectionReadModelObjectSchema.extend({
  projects: z.array(projectReadModelObjectSchema.readonly()).readonly(),
  items: z.array(sharedItemReadModelSchema).readonly(),
  risks: z.array(sharedRiskReadModelSchema).readonly(),
  decisions: z.array(sharedDecisionReadModelSchema).readonly(),
  activities: z.array(sectionActivitySchema).max(0).readonly(),
  reviews: z.array(sectionReviewViewSchema.readonly()).max(0).readonly(),
});

/** Describes the co-lead shared-product lens with author-private fields absent. */
export const sharedReportSectionReadModelSchema =
  sharedReportSectionReadModelObjectSchema.readonly();

/** Identifies published item and decision records that current drafts cannot delete. */
export const publishedLineageSchema = z
  .object({
    itemStableIds: z.array(z.string().min(1)).readonly(),
    decisionStableIds: z.array(z.string().min(1)).readonly(),
  })
  .readonly();

/**
 * Frozen publication section with immutable author-group ownership.
 *
 * Live read models keep these fields optional because draft authorization is
 * resolved from current database relations. Publication snapshots require
 * both values so restored reports can be scoped without live ReportSection
 * rows and malformed snapshots fail closed.
 */
export const publishedReportSectionReadModelSchema = reportSectionReadModelObjectSchema
  .extend({
    groupId: z.uuid(),
    groupName: z.string().min(1),
    // Snapshots stored before this marker existed are frozen all the same.
    statusesFrozen: z.literal(true).default(true),
    projects: z.array(publishedProjectReadModelSchema).readonly(),
    activities: z.array(publishedActivitySchema).readonly().default([]),
    items: z.array(recordsInPublication.item).readonly(),
    risks: z.array(recordsInPublication.risk).readonly(),
    decisions: z.array(recordsInPublication.decision).readonly(),
    // Absent on snapshots frozen before omission metadata existed: readers
    // treat absence as unknown. A present but malformed value is rejected.
    recordOmission: recordOmissionSchema.optional(),
  })
  .superRefine(addSectionStageIssues)
  .superRefine((section, context) => {
    const firstIndexes = new Map(
      section.items.map((item, index) => [item.stableId, index] as const).toReversed(),
    );
    section.items.forEach((item, index) => {
      if (firstIndexes.get(item.stableId) !== index) {
        context.addIssue({
          code: "custom",
          path: ["items", index, "stableId"],
          message: "Item stableId must be unique within its published section.",
        });
      }
    });
  })
  .readonly();

/** Describes a frozen publication section through the co-lead shared lens. */
export const sharedPublishedReportSectionReadModelSchema = sharedReportSectionReadModelObjectSchema
  .extend({
    groupId: z.uuid(),
    groupName: z.string().min(1),
    statusesFrozen: z.literal(true).default(true),
    projects: z
      .array(publishedProjectReadModelSchema.unwrap().omit({ catalogName: true }).readonly())
      .readonly(),
    items: z.array(recordsInPublication.sharedItem).readonly(),
    risks: z.array(recordsInPublication.sharedRisk).readonly(),
    decisions: z.array(recordsInPublication.sharedDecision).readonly(),
  })
  .superRefine(addSectionStageIssues)
  .readonly();

/** Describes one lead's submission state in the head dashboard. */
export const submissionDashboardRowSchema = z
  .object({
    leadId: z.uuid(),
    leadName: z.string().min(1),
    role: roleSchema,
    projectNames: z.array(z.string().min(1)).readonly(),
    status: reportSectionStatusSchema,
    submittedAt: z.coerce.date().nullable(),
  })
  .readonly();

/** Raw client payload accepted by the draft-save decoder. */
export type DraftSavePayload = z.input<typeof draftSaveSchema>;
/** Validated draft state used by section write operations. */
export type DraftSaveInput = z.infer<typeof draftSaveSchema>;
/** Raw client payload accepted by the section-submit decoder. */
export type SubmitSectionPayload = z.input<typeof submitSectionSchema>;
/** Validated section submission used by write operations. */
export type SubmitSectionInput = z.infer<typeof submitSectionSchema>;
/** Complete section state exposed to report clients. */
export type ReportSectionReadModel = z.infer<typeof reportSectionReadModelSchema>;
/** Co-lead shared-product section with author-private fields absent. */
export type SharedReportSectionReadModel = z.infer<typeof sharedReportSectionReadModelSchema>;
/** Published record identities protected by the resolve-not-delete contract. */
export type PublishedLineage = z.infer<typeof publishedLineageSchema>;
/** Complete section state frozen into an immutable publication snapshot. */
export type PublishedReportSectionReadModel = z.infer<typeof publishedReportSectionReadModelSchema>;
/** Frozen publication section through the co-lead shared-product lens. */
export type SharedPublishedReportSectionReadModel = z.infer<
  typeof sharedPublishedReportSectionReadModelSchema
>;
/** Product context exposed inside a section read model. */
export type ProjectReadModel = z.infer<typeof projectReadModelSchema>;
/** Department activity and its derived reporting status. */
export type SectionActivity = z.infer<typeof sectionActivitySchema>;
/** Lead submission state displayed in the head dashboard. */
export type SubmissionDashboardRow = z.infer<typeof submissionDashboardRowSchema>;

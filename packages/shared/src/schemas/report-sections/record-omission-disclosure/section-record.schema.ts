import { z } from "zod";

import {
  addNextStepTextIssue,
  addParentStageIssues,
  addParentXorIssue,
  addPausedReasonIssues,
  itemTypeSchema,
  itemWorkflowStatusSchema,
  type ProductParent,
  riskSeveritySchema,
  SAFE_TEXT_MAX_LENGTH,
  safeText,
  trafficLightStatusSchema,
  writeStageNamesField,
} from "../../primitives/report-primitives.schema.js";
import { storedStageNamesField, storedText } from "../../primitives/stored-text.schema.js";
import { recordCommentViewSchema } from "../../review/review.schema.js";
import { itemOutcomeEventSchema, itemResolutionSchema } from "../item-outcome.schema.js";

const ITEM_TAG_MAX_LENGTH = 50;
const DECISION_OWNER_MAX_LENGTH = 200;

/** Maximum length of the catalogue activity name and its weekly title override. */
export const MAX_ACTIVITY_NAME_LENGTH = 200;

// Blank/whitespace override resets to null (fall back to the catalogue name);
// a non-blank value is trimmed to the catalogue-name limit.
const titleOverrideField = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  },
  safeText({ max: MAX_ACTIVITY_NAME_LENGTH }).nullable().optional(),
);

// The form emits an empty string when a lead clears the description. Accept
// only blank strings as the reset branch; non-blank notes retain safeText's
// existing null-byte, visible-character, and length checks.
const activityNoteField = z
  .union([
    safeText(),
    z
      .string()
      .max(SAFE_TEXT_MAX_LENGTH)
      .refine((value) => value.trim() === "", {
        error: "Blank text resets the Activity description.",
      }),
    z.null(),
  ])
  .transform((value) => (typeof value === "string" && value.trim() === "" ? null : value))
  .optional();

/** Accepts a lead-authored traffic-light status for one product. */
export const projectStatusInputSchema = z
  .object({
    projectId: z.uuid(),
    status: trafficLightStatusSchema.optional(),
  })
  .readonly();

/** Accepts a lead-authored status, weekly title override and note for one activity. */
export const activityStatusInputSchema = z
  .object({
    activityId: z.uuid(),
    status: trafficLightStatusSchema.nullable().optional(),
    titleOverride: titleOverrideField,
    note: activityNoteField,
  })
  .readonly();

/** Describes a product linked to a department activity. */
export const linkedProductSchema = z
  .object({
    productId: z.uuid(),
    productName: z.string().min(1),
  })
  .readonly();

/** Describes an activity visible in a report section and its derived status. */
export const sectionActivitySchema = z
  .object({
    activityId: z.uuid(),
    activityName: storedText(),
    // Weekly override of activityName; null/absent renders the catalogue name.
    // Consumers treat a blank stored override as absent, so it stays readable.
    titleOverride: z.string().nullable().optional(),
    status: trafficLightStatusSchema.nullable(),
    note: z.string().nullable().optional(),
    jiraAccounts: z.array(storedText()).readonly(),
    linkedProducts: z.array(linkedProductSchema).readonly().default([]),
    derivedStatus: trafficLightStatusSchema.nullable().default(null),
    alarmFloor: trafficLightStatusSchema.nullable().default(null),
  })
  .readonly();

/** Accepts a lead-authored status for one assigned product stage. */
export const stageStatusInputSchema = z
  .object({
    projectId: z.uuid(),
    stageId: z.uuid(),
    status: trafficLightStatusSchema.nullable().optional(),
  })
  .readonly();

const itemInputObjectSchema = z.object({
  id: z.uuid().optional(),
  stableId: z.uuid().optional(),
  projectId: z.uuid().nullable().optional(),
  activityId: z.uuid().nullable().optional(),
  type: itemTypeSchema,
  text: safeText(),
  tag: safeText({ max: ITEM_TAG_MAX_LENGTH }),
  workflowStatus: itemWorkflowStatusSchema,
  carriedOver: z.boolean().default(false),
  priorityRank: z.number().int().min(1).nullable().optional(),
  pausedReason: safeText().nullable().optional(),
  nextStepText: safeText().nullable().optional(),
  stageNames: writeStageNamesField,
});

const addReadParentXorIssues = (
  value: {
    readonly projectId?: string | null | undefined;
    readonly productId?: string | null | undefined;
    readonly activityId?: string | null | undefined;
    readonly stageNames: readonly string[];
  },
  productPath: "projectId" | "productId",
  ctx: z.RefinementCtx,
): void => {
  const productId = productPath === "productId" ? value.productId : value.projectId;
  const parents = { productId, activityId: value.activityId };
  if (!addParentXorIssue(parents, productPath, ctx)) {
    return;
  }
  addParentStageIssues(parents, value.stageNames.length, ctx);
};

/** Accepts the shared fields of an item draft or read model. */
export const itemInputSchema = itemInputObjectSchema.superRefine(addPausedReasonIssues).readonly();

// Read models carry stored text; only the write schemas apply safeText.
const itemReadModelObjectSchema = itemInputObjectSchema.extend({
  text: storedText(),
  tag: storedText(),
  pausedReason: storedText().nullable().optional(),
  nextStepText: storedText().nullable().optional(),
  stageNames: storedStageNamesField,
  comments: z.array(recordCommentViewSchema.readonly()).readonly().optional(),
  resolution: itemResolutionSchema.nullable().optional(),
  outcomeHistory: z.array(itemOutcomeEventSchema).readonly().optional(),
});

/** Describes an item returned to its author-visible report clients. */
export const itemReadModelSchema = itemReadModelObjectSchema
  .superRefine((value, ctx) => {
    addReadParentXorIssues(value, "projectId", ctx);
  })
  .superRefine(addPausedReasonIssues)
  .readonly();

/** Describes an item in the co-lead shared lens with private fields omitted. */
export const sharedItemReadModelSchema = itemReadModelObjectSchema
  .extend({
    comments: z.never().optional(),
    pausedReason: z.never().optional(),
    nextStepText: z.never().optional(),
    resolution: z.never().optional(),
    outcomeHistory: z.never().optional(),
  })
  .superRefine((value, ctx) => {
    addReadParentXorIssues(value, "projectId", ctx);
  })
  .readonly();

const riskInputObjectSchema = z.object({
  id: z.uuid().optional(),
  stableId: z.uuid().optional(),
  projectId: z.uuid().nullable().optional(),
  activityId: z.uuid().nullable().optional(),
  risk: safeText(),
  impact: safeText(),
  mitigation: safeText(),
  severity: riskSeveritySchema,
  stageNames: writeStageNamesField,
});

/** Accepts the shared fields of a risk draft or read model. */
export const riskInputSchema = riskInputObjectSchema.readonly();

const riskReadModelObjectSchema = riskInputObjectSchema.extend({
  risk: storedText(),
  impact: storedText(),
  mitigation: storedText(),
  stageNames: storedStageNamesField,
  comments: z.array(recordCommentViewSchema.readonly()).readonly().optional(),
});

/** Describes a risk returned to report clients with review comments. */
export const riskReadModelSchema = riskReadModelObjectSchema
  .superRefine((value, ctx) => {
    addReadParentXorIssues(value, "projectId", ctx);
  })
  .readonly();

/** Describes a risk in the co-lead shared lens with comments omitted. */
export const sharedRiskReadModelSchema = riskReadModelObjectSchema
  .extend({ comments: z.never().optional() })
  .superRefine((value, ctx) => {
    addReadParentXorIssues(value, "projectId", ctx);
  })
  .readonly();

const decisionInputObjectSchema = z.object({
  id: z.uuid().optional(),
  stableId: z.uuid().optional(),
  text: safeText(),
  owner: safeText({ max: DECISION_OWNER_MAX_LENGTH }),
  deadline: z.coerce.date().nullable().optional(),
  impact: safeText(),
  resolvedAt: z.coerce.date().nullable().optional(),
  stageNames: writeStageNamesField,
  productId: z.uuid().nullable().optional(),
  activityId: z.uuid().nullable().optional(),
});

/** Accepts the shared fields of a decision draft or read model. */
export const decisionInputSchema = decisionInputObjectSchema.readonly();

const decisionReadModelObjectSchema = decisionInputObjectSchema.extend({
  text: storedText(),
  owner: storedText(),
  impact: storedText(),
  stageNames: storedStageNamesField,
  comments: z.array(recordCommentViewSchema.readonly()).readonly().optional(),
});

/** Describes a decision returned to report clients with review comments. */
export const decisionReadModelSchema = decisionReadModelObjectSchema
  .superRefine((value, ctx) => {
    addReadParentXorIssues(value, "productId", ctx);
  })
  .readonly();

/** Describes a decision in the co-lead shared lens with comments omitted. */
export const sharedDecisionReadModelSchema = decisionReadModelObjectSchema
  .extend({ comments: z.never().optional() })
  .superRefine((value, ctx) => {
    addReadParentXorIssues(value, "productId", ctx);
  })
  .readonly();

const addParentXorIssues = (
  value: {
    readonly activityId?: string | null | undefined;
    readonly stageNames?: readonly string[] | undefined;
  },
  { productId, productPath }: ProductParent,
  ctx: z.RefinementCtx,
): void => {
  const parents = { productId, activityId: value.activityId };
  addParentXorIssue(parents, productPath, ctx);
  addParentStageIssues(parents, value.stageNames?.length ?? 0, ctx);
};

/** Validates an item write against parent and workflow-status invariants. */
export const itemWriteSchema = itemInputObjectSchema
  .superRefine((value, ctx) => {
    addParentXorIssues(value, { productId: value.projectId, productPath: "projectId" }, ctx);
    addPausedReasonIssues(value, ctx);
    addNextStepTextIssue(value, ctx);
  })
  .readonly();

/** Validates a risk write against its product-or-activity parent invariant. */
export const riskWriteSchema = riskInputObjectSchema
  .superRefine((value, ctx) => {
    addParentXorIssues(value, { productId: value.projectId, productPath: "projectId" }, ctx);
  })
  .readonly();

/** Validates a decision write against its product-or-activity parent invariant. */
export const decisionWriteSchema = decisionInputObjectSchema
  .superRefine((value, ctx) => {
    addParentXorIssues(value, { productId: value.productId, productPath: "productId" }, ctx);
  })
  .readonly();

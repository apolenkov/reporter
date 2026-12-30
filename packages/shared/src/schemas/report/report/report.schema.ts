import { z } from "zod";

import { publicationReadinessSchema } from "../../period/publication-readiness.schema.js";
import { addReportIdentityIssues } from "../../primitives/report-identity.validation.js";
import {
  periodStateSchema,
  periodStatusSchema,
  reportDate,
  reportSectionStatusSchema,
  reportStatusSchema,
  trafficLightStatusSchema,
} from "../../primitives/report-primitives.schema.js";
import { resolvableTimeZoneSchema } from "../../report-assistant-search-plan/time-zone.schema.js";
import { recordOmissionSummarySchema } from "../../report-sections/record-omission-disclosure/record-omission.schema.js";
import {
  publishedReportSectionReadModelSchema,
  reportSectionReadModelSchema,
} from "../../report-sections/record-omission-disclosure/section.schema.js";

/**
 * Live lead-section activity row; `lastEditAt` is derived from child records.
 */
const activityLiveRowSchema = z
  .object({
    reportId: z.uuid(),
    reportSectionId: z.uuid().nullable(),
    leadId: z.uuid(),
    leadName: z.string().min(1),
    // Closed publications do not consult mutable User rows. The address is
    // therefore unavailable on frozen activity rows; live rows still carry it.
    email: z.email().nullable(),
    status: reportSectionStatusSchema,
    itemCount: z.number().int().min(0),
    riskCount: z.number().int().min(0),
    decisionCount: z.number().int().min(0),
    priorityCount: z.number().int().min(0),
    lastEditAt: z.coerce.date().nullable(),
    submittedAt: z.coerce.date().nullable(),
    // Set once the section has been sent back to draft: its first submission
    // time is gone, so lateness can no longer be judged from `submittedAt`.
    returned: z.boolean().optional(),
  })
  .readonly();

/** Live submission activity for one lead in the current reporting period. */
export type ActivityLiveRow = z.infer<typeof activityLiveRowSchema>;

/** Describes live lead activity and period context for the admin dashboard. */
export const activityLiveResponseSchema = z
  .object({
    reportId: z.uuid().nullable(),
    periodStart: reportDate().nullable(),
    periodEnd: reportDate().nullable(),
    periodStatus: periodStatusSchema.nullable(),
    rows: z.array(activityLiveRowSchema).readonly(),
  })
  .readonly();

/** Live activity dashboard state for the current reporting period. */
export type ActivityLiveResponse = z.infer<typeof activityLiveResponseSchema>;

/** Describes aggregate traffic-light totals for an assembled report. */
export const portfolioOverviewSchema = z
  .object({
    status: trafficLightStatusSchema,
    totals: z
      .object({
        green: z.number().int().min(0),
        yellow: z.number().int().min(0),
        red: z.number().int().min(0),
      })
      .readonly(),
  })
  .readonly();

/** Describes the immutable report document consumed by export surfaces. */
const assembledReportObjectSchema = z.object({
  reportId: z.uuid(),
  periodStart: reportDate(),
  periodEnd: reportDate(),
  deadline: reportDate().nullable(),
  status: reportStatusSchema,
  publishedAt: z.coerce.date().nullable(),
  publishedById: z.uuid().nullable(),
  publishedByName: z.string().min(1).nullable(),
  portfolioOverview: portfolioOverviewSchema,
  sections: z.array(reportSectionReadModelSchema).readonly(),
});

/** Validates the mutable assembled report read model and its publication invariant. */
export const assembledReportSchema = assembledReportObjectSchema
  .superRefine(addReportIdentityIssues)
  .superRefine((report, context) => {
    if (report.status === "published" && report.publishedAt === null) {
      context.addIssue({
        code: "custom",
        path: ["publishedAt"],
        message: "Published reports require a publication timestamp.",
      });
    }
  })
  .readonly();

/**
 * Immutable publication payload. Unlike a live assembled draft, every section
 * must carry its publish-time author group so restored reports remain safely
 * scopeable without mutable ReportSection/User relations.
 */
export const publishedReportSnapshotSchema = assembledReportObjectSchema
  .extend({
    schemaVersion: z.union([z.literal(1), z.literal(2)]).optional(),
    status: z.literal("published"),
    publishedAt: z.coerce.date(),
    sections: z.array(publishedReportSectionReadModelSchema).readonly(),
    // Org-wide submission counts frozen into a Head/Admin PDF job, whose
    // sections are scoped to the caller's groups (weekly-progress-denominator).
    orgProgress: z
      .object({
        submitted: z.number().int().min(0),
        total: z.number().int().min(0),
      })
      .optional(),
  })
  .refine(
    (snapshot) =>
      snapshot.schemaVersion !== 2 ||
      snapshot.sections.every(
        (section) =>
          section.activities.length === 0 &&
          ![...section.items, ...section.risks, ...section.decisions].some(
            (row) => row.activityId != null,
          ),
      ),
    "Legacy activity records cannot appear in a version 2 snapshot.",
  )
  .superRefine(addReportIdentityIssues)
  .readonly();

/** Defines the lifecycle states exposed for an asynchronous PDF export. */
export const pdfExportStatusSchema = z.enum(["queued", "completed", "failed", "recovery_required"]);

/** Describes the observable state and artifact metadata of a PDF export job. */
export const pdfExportJobSchema = z
  .object({
    jobId: z.uuid(),
    reportId: z.uuid(),
    status: pdfExportStatusSchema,
    // Monotonic dispatch generation; the first dispatch is generation 1.
    generation: z.number().int().min(1),
    requestedAt: z.coerce.date(),
    completedAt: z.coerce.date().nullable(),
    checksum: z.string().nullable(),
    templateVersion: z.string().min(1),
    artifactUrl: z.string().min(1).nullable(),
  })
  .readonly();

/**
 * Status target behind `/reports/latest`: the current editable period when it
 * has a viewer-visible section, else the newest viewer-visible `published`
 * report, else `null` (empty state).
 */
export const latestForViewerReportSchema = z
  .object({
    reportId: z.uuid().nullable(),
  })
  .readonly();
/** Viewer status target resolved from the current or latest published report. */
export type LatestForViewerReport = z.infer<typeof latestForViewerReportSchema>;

/** Describes one product's aggregate status in the report overview. */
export const portfolioProductOverviewSchema = z
  .object({
    productId: z.uuid(),
    productName: z.string().min(1),
    worstStatus: trafficLightStatusSchema.nullable(),
    stageCount: z.number().int().min(0),
    leadIds: z.array(z.uuid()).readonly(),
    leadNames: z.array(z.string().min(1)).readonly(),
  })
  .readonly();

/** Stable identities prevent display-name collisions in downstream joins. */
const escalationIdentityShape = {
  productId: z.uuid(),
  productName: z.string().min(1),
  authorId: z.uuid(),
  leadName: z.string().min(1),
};

// An unstaged project has an empty joined label. The section validates stage ownership.
const riskEscalationShape = {
  ...escalationIdentityShape,
  stageName: z.string(),
  description: z.string(),
};

/** Describes a head-facing call-out that requires attention. */
export const escalationSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("blocked"),
      ...riskEscalationShape,
    })
    .readonly(),
  z
    .object({
      type: z.literal("unresolved_risk"),
      ...riskEscalationShape,
    })
    .readonly(),
  z
    .object({
      // A mark without a risk has no record text; each surface words it. It is
      // disclosed beside the status and counts as neither risk nor blocker.
      type: z.literal("unbacked_mark"),
      ...escalationIdentityShape,
      mark: trafficLightStatusSchema.exclude(["green"]),
    })
    .readonly(),
]);

// A server from before the single status rule sent one `at_risk` call-out per red
// product and did not say whether a risk explained it.
const formerRedCallOutSchema = z
  .object({ type: z.literal("at_risk"), ...escalationIdentityShape })
  .readonly();

// A former red call-out reads as a mark unless a blocker of the same author explains it.
const escalationListSchema = z
  .array(z.discriminatedUnion("type", [...escalationSchema.options, formerRedCallOutSchema]))
  .readonly()
  .transform((entries): readonly Escalation[] =>
    entries.flatMap((entry): readonly Escalation[] => {
      if (entry.type !== "at_risk") return [entry];
      const isExplained = entries.some(
        ({ type, productId, authorId }) =>
          type === "blocked" && productId === entry.productId && authorId === entry.authorId,
      );
      return isExplained ? [] : [{ ...entry, type: "unbacked_mark", mark: "red" }];
    }),
  );

/** Describes the live weekly report state consumed by report pages. */
export const weeklyReportReadModelSchema = z
  .object({
    reportId: z.uuid(),
    periodStart: reportDate(),
    periodEnd: reportDate(),
    deadline: reportDate().nullable(),
    // The zone `deadline` is shown in. Absent in a PDF render, which reads a
    // frozen copy and prints no deadline.
    organizationTimeZone: resolvableTimeZoneSchema.optional(),
    periodState: periodStateSchema,
    periodStatus: periodStatusSchema,
    // Archiving leaves `periodStatus` at "published", so this is the only signal
    // that separates an archived report from a live published one.
    archived: z.boolean(),
    weekLabel: z.string().nullable(),
    // `departmentName` is NOT on the weekly read model. Frontends pull the
    // brand label from `auth.me.organization` hydrated on every authenticated
    // request (one source of truth).
    submissionCount: z.number().int().min(0),
    totalLeads: z.number().int().min(0),
    // Null means no sendable deadline rule (including closed publications).
    // The concrete id is carried through manual dispatch to avoid selecting an
    // unrelated escalation rule after the capability check.
    activeDeadlineReminderRuleId: z.uuid().nullable(),
    portfolioOverview: z.array(portfolioProductOverviewSchema).readonly(),
    leadSections: z.array(reportSectionReadModelSchema).readonly(),
    escalations: escalationListSchema,
    // Incomplete risks and decisions left out of `leadSections`, counted in
    // the caller's authorized scope only.
    recordOmissions: recordOmissionSummarySchema,
    // What publishing would leave out across every group's sections, since a
    // publication freezes them all. Totals only, and only on a live report
    // read by a role that runs the period lifecycle.
    publicationOmissions: recordOmissionSummarySchema.optional(),
    // Approved sections and pending return requests across every group, under
    // the same conditions as `publicationOmissions`.
    publicationReadiness: publicationReadinessSchema.optional(),
  })
  .readonly();

/**
 * Response for `weeklyReport.get`. With no active Period the procedure returns
 * the `no-period` sentinel rather than throwing NOT_FOUND, so consumers branch
 * on `status` instead of treating an ordinary empty state as a query failure.
 */
export const weeklyReportGetResponseSchema = z
  .discriminatedUnion("status", [
    weeklyReportReadModelSchema
      .unwrap()
      .extend({ status: z.literal("active") })
      .readonly(),
    z.object({ status: z.literal("no-period"), report: z.null() }).readonly(),
  ])
  .readonly();

/** Lifecycle status stored on a reporting period. */
export type PeriodStatus = z.infer<typeof periodStatusSchema>;
/** Full reporting-period state including archive status. */
export type PeriodState = z.infer<typeof periodStateSchema>;
/** Aggregate status for one product in the report overview. */
export type PortfolioProductOverview = z.infer<typeof portfolioProductOverviewSchema>;
/** Head-facing report call-out requiring attention. */
export type Escalation = z.infer<typeof escalationSchema>;
/** Live weekly report state returned to report pages. */
export type WeeklyReportReadModel = z.infer<typeof weeklyReportReadModelSchema>;
/** Active weekly report or explicit no-period response. */
export type WeeklyReportGetResponse = z.infer<typeof weeklyReportGetResponseSchema>;

/** Aggregate traffic-light totals for an assembled report. */
export type PortfolioOverview = z.infer<typeof portfolioOverviewSchema>;
/** Immutable report document consumed by export surfaces. */
export type AssembledReport = z.infer<typeof assembledReportSchema>;
/** Immutable, ownership-complete publication snapshot. */
export type PublishedReportSnapshot = z.infer<typeof publishedReportSnapshotSchema>;
/** Observable state and artifact metadata of a PDF export job. */
export type PdfExportJob = z.infer<typeof pdfExportJobSchema>;

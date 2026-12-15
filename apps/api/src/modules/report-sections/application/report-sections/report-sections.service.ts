import {
  type AuthorReportSectionReadModel,
  authorReportSectionReadModelSchema,
  deletedIncompleteRecordsOf,
  type IncompleteDraftSaveInput,
  type IncompleteDraftSavePayload,
  incompleteDraftSaveSchema,
  MS_PER_SECOND,
  type ReportSectionReadModel,
  reportSectionReadModelSchema,
  type SubmitSectionInput,
  type SubmitSectionPayload,
  submitSectionSchema,
  validateActivityStatuses,
  validateRecordActivityIds,
  validateStageOwnership,
  validateSubmitInput,
} from "@weeklyreport/shared";

import { type AppLogger } from "../../../../lib/logger/logger.js";
import { findPublishedRecordViolation } from "../../domain/published-record-guard.js";
import { mergeSection } from "../../domain/report-section-merge/report-section-merge.js";
import {
  type ReportPeriodWriteGate,
  ReportSectionAccessError,
  ReportSectionDomainError,
  ReportSectionNotFoundError,
  type ReportSectionsRepository,
} from "../lead-form/report-sections.contract.js";
import { type ReportSectionsTelemetry } from "../lead-form/report-sections-telemetry.port.js";

export {
  REPORT_SECTIONS_REPOSITORY,
  type ReportPeriodWriteGate,
  ReportSectionAccessError,
  ReportSectionDomainError,
  ReportSectionNotFoundError,
  type ReportSectionsRepository,
  type SectionReadScope,
  SectionVersionConflictError,
} from "../lead-form/report-sections.contract.js";

export class ReportSectionsService {
  constructor(
    private readonly repository: ReportSectionsRepository,
    private readonly telemetry: ReportSectionsTelemetry,
    private readonly logger: AppLogger,
  ) {}

  private assertCanEditSection(section: AuthorReportSectionReadModel, actorUserId: string): void {
    if (section.authorId !== actorUserId) {
      throw new ReportSectionAccessError("Can only edit your own section.");
    }
  }

  // Hard-reject a write whose new/changed row carries a stage the section
  // AUTHOR does not own on that product. Runs on both write paths before
  // persistence; the author's server-loaded ownedStages is the reference.
  private assertStageOwnership(
    section: AuthorReportSectionReadModel,
    input: IncompleteDraftSaveInput | SubmitSectionInput,
  ): void {
    const violation = validateStageOwnership(section, input).at(0);
    if (violation) {
      throw new ReportSectionDomainError(violation.code, violation.message);
    }
  }

  // Hard-reject a write whose activity slice carries an activityId not
  // attached/seeded for the author. The server-loaded seeded set is the
  // reference — the delete-recreate never trusts client-supplied ids.
  private assertActivityAttachment(
    section: AuthorReportSectionReadModel,
    input: IncompleteDraftSaveInput | SubmitSectionInput,
  ): void {
    // Two client-trust gaps, same seeded-set reference, same reject: the
    // status-slice guard plus the record-parent guard for rows parented by an
    // unattached activityId. First violation wins.
    const violation =
      validateActivityStatuses(section, input).at(0) ??
      validateRecordActivityIds(section, input).at(0);
    if (violation) {
      throw new ReportSectionDomainError(violation.code, violation.message);
    }
  }

  // Resolve-not-delete: a published-lineage item/decision cannot be dropped
  // from the section — stableId is client-authoritative on the payload, so
  // preservation is verified server-side (comparison in published-record-guard).
  private async assertPublishedRecordsPreserved(
    section: AuthorReportSectionReadModel,
    input: IncompleteDraftSaveInput | SubmitSectionInput,
  ): Promise<void> {
    const published = await this.repository.getPublishedLineage(section);
    const violation = findPublishedRecordViolation(published, input);
    if (violation) {
      throw new ReportSectionDomainError(violation.code, violation.message);
    }
  }

  private assertPeriodEditable(
    gate: ReportPeriodWriteGate | null,
    action: "edit" | "submit",
  ): void {
    if (gate === null) throw new ReportSectionNotFoundError("Missing report.");
    if (!gate.archived && (gate.periodStatus === "open" || gate.periodStatus === "reopened"))
      return;

    throw new ReportSectionDomainError(
      "SECTION_ALREADY_SUBMITTED",
      `Cannot ${action} sections of a published report.`,
    );
  }

  // The session's section pointer is a cache, not proof: only the stored
  // author is served, and a foreign pointer answers like a missing section.
  async getActiveSection(
    reportSectionId: string,
    actorId: string,
  ): Promise<ReportSectionReadModel> {
    const section = await this.repository.getSectionById(reportSectionId);

    if (section?.authorId !== actorId) {
      throw new ReportSectionNotFoundError(`Report section ${reportSectionId} was not found.`);
    }

    return reportSectionReadModelSchema.parse(section);
  }

  // The section a write replaces, with its author's incomplete drafts: the
  // ownership checks must see every stored record. Only a write path may call
  // this, and it proves the actor is the author before using or returning it.
  private async getSectionForWrite(reportSectionId: string): Promise<AuthorReportSectionReadModel> {
    const section = await this.repository.getSectionById(reportSectionId, "author");

    if (!section) {
      throw new ReportSectionNotFoundError(`Report section ${reportSectionId} was not found.`);
    }

    return authorReportSectionReadModelSchema.parse(section);
  }

  async saveDraft(
    input: IncompleteDraftSavePayload,
    // Writing actor is mandatory: the authenticated caller, never an optional
    // identity that would let a write slip through unowned. The router passes
    // `ctx.session.userId` (reports.router.ts).
    actorUserId: string,
  ): Promise<AuthorReportSectionReadModel> {
    const parsedInput = incompleteDraftSaveSchema.parse(input);
    const section = await this.getSectionForWrite(parsedInput.reportSectionId);
    this.assertCanEditSection(section, actorUserId);

    const writeGate = await this.repository.getReportPeriodWriteGateForSection(
      section.reportSectionId,
    );

    this.assertPeriodEditable(writeGate, "edit");

    if (section.status === "submitted") {
      throw new ReportSectionDomainError(
        "SECTION_ALREADY_SUBMITTED",
        "Submitted sections are read-only.",
      );
    }

    this.assertStageOwnership(section, parsedInput);
    this.assertActivityAttachment(section, parsedInput);
    await this.assertPublishedRecordsPreserved(section, parsedInput);

    const saved = await this.repository.saveSection(
      // Wall clock read at the boundary; mergeSection stays pure.
      mergeSection(section, parsedInput, "draft", new Date()),
      // Expected version is the CLIENT-loaded value, not the freshly-fetched
      // row's — otherwise the compare-and-set always matches and the lock is a
      // no-op.
      parsedInput.version,
      deletedIncompleteRecordsOf(parsedInput),
    );
    this.logger.info("section draft saved", {
      reportSectionId: parsedInput.reportSectionId,
      authorId: section.authorId,
    });
    return saved;
  }

  async submitSection(
    input: SubmitSectionPayload,
    // Same mandatory writing-actor contract as saveDraft.
    actorUserId: string,
  ): Promise<ReportSectionReadModel> {
    const parsedInput = submitSectionSchema.parse(input);
    const section = await this.getSectionForWrite(parsedInput.reportSectionId);
    this.assertCanEditSection(section, actorUserId);

    // Gate the destructive delete-recreate on the canonical period status, not
    // the Report.status column: a section can sit in `draft` under a
    // published period, and submitting would rewrite rows the snapshot froze.
    const writeGate = await this.repository.getReportPeriodWriteGateForSection(
      section.reportSectionId,
    );

    this.assertPeriodEditable(writeGate, "submit");

    // Integrity before completeness: a stage the author does not own is a hard
    // authz reject, checked before the traffic-light / current-item nags.
    this.assertStageOwnership(section, parsedInput);
    this.assertActivityAttachment(section, parsedInput);
    await this.assertPublishedRecordsPreserved(section, parsedInput);

    const errors = validateSubmitInput(section, parsedInput);

    if (errors.length > 0) {
      const firstError = errors.at(0);
      // `errors.length > 0` guarantees firstError exists, but TS narrows the
      // field access to `T | undefined` — explicit guard satisfies strict.
      if (firstError) {
        throw new ReportSectionDomainError(firstError.code, firstError.message);
      }
    }

    // A submitted section holds complete records only: the payload is strict,
    // and the save rejects any stored incomplete draft it would silently drop,
    // so both the merged and the saved section parse as the complete model.
    const saved = reportSectionReadModelSchema.parse(
      await this.repository.saveSection(
        reportSectionReadModelSchema.parse(
          mergeSection(section, parsedInput, "submitted", new Date()),
        ),
        parsedInput.version,
        deletedIncompleteRecordsOf(parsedInput),
      ),
    );

    // Always bump the submission counter, labelled by the same `late` flag
    // persisted on the row, so dashboard math matches the UI badge. Telemetry
    // must never break the write path, hence the defensive try/catch.
    try {
      this.telemetry.recordSectionSubmitted(saved.late);
      // Diagnostic latency samples use the fresh post-save deadline. The late
      // counter always uses the flag decided under the transaction lock.
      const meta = await this.repository.getReportMeta(section.reportId);
      if (meta?.deadline) {
        // Signed seconds: positive = late, negative = submitted early. A
        // cleared deadline has no reference point — no histogram sample.
        const deltaSeconds = (Date.now() - meta.deadline.getTime()) / MS_PER_SECOND;
        this.telemetry.observeSubmissionLatency(deltaSeconds);
      }
    } catch {
      // Never let metric emission corrupt the submit response.
    }

    this.logger.info("section submitted", {
      reportSectionId: parsedInput.reportSectionId,
      authorId: section.authorId,
      late: saved.late,
    });
    return saved;
  }

  async myHistory(
    authorId: string,
    pagination: { cursor?: string | undefined; limit: number },
  ): Promise<
    Readonly<{
      items: readonly Readonly<{
        sectionId: string;
        reportId: string;
        periodStart: Date;
        periodEnd: Date;
        reportStatus: "draft" | "published";
        sectionStatus: "draft" | "submitted";
        submittedAt: Date | null;
        publishedAt: Date | null;
        publishedOmissions?:
          Readonly<{ risks: number; decisions: number; unknown: boolean }> | undefined;
        retainedDrafts?:
          | Readonly<{
              risks: number;
              decisions: number;
              readOnlyReason: "archived" | "published" | "reopened" | "not-current";
            }>
          | undefined;
        trafficLights?: Readonly<{ green: number; yellow: number; red: number }> | undefined;
        itemCount?: number | undefined;
        riskCount?: number | undefined;
        decisionCount?: number | undefined;
        priorityCount?: number | undefined;
        productCount?: number | undefined;
        archived?: boolean | undefined;
        reopened?: boolean | undefined;
        createdAt?: Date | undefined;
        updatedAt?: Date | undefined;
        lastEditAt?: Date | null | undefined;
      }>[];
      nextCursor: string | null;
    }>
  > {
    return this.repository.getMyHistoryPage(authorId, pagination);
  }
}

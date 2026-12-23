import { TRPCError } from "@trpc/server";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  AdminAccessError,
  AdminGroupProductConflictError,
  AdminLastActiveGroupError,
  AdminLastAdminError,
  AdminPeriodAlreadyArchivedError,
  AdminPeriodNotFoundError,
  AdminPeriodOverlapError,
  AdminPeriodStaleStateError,
  AdminProjectNotFoundError,
  AdminRecordChangedError,
  AdminReminderPolicyConflictError,
  AdminReminderPolicyNotFoundError,
  AdminReopenRequestAlreadyProcessedError,
  AdminReopenRequestNotFoundError,
  AdminReportingGroupNotFoundError,
  AdminSelfLockoutError,
  AdminSnapshotConflictError,
  AdminStageAssignmentNotFoundError,
  AdminStageAssignmentReferenceNotFoundError,
  AdminUserActivityAssignmentConflictError,
  AdminUserConflictError,
  AdminUserNotFoundError,
  AdminUserPublishedHistoryError,
  AdminUserReportingGroupRequiredError,
} from "../../../modules/admin/index.js";
import {
  AiPromptConfigurationError,
  AiPromptConflictError,
  AiPromptNotFoundError,
} from "../../../modules/ai-prompts/index.js";
import {
  AiProviderConfigurationError,
  AiProviderConflictError,
  AiProviderNotFoundError,
  CredentialCodecError,
  ProviderUrlPolicyError,
} from "../../../modules/ai-provider/index.js";
import { ArchiveCursorError, ArchiveDomainError } from "../../../modules/archive/index.js";
import { CarryOverConflictError, CarryOverDomainError } from "../../../modules/carry-over/index.js";
import { PdfExportDomainError } from "../../../modules/pdf-export/index.js";
import {
  PeriodAccessError,
  PeriodLifecycleIntegrityError,
  PeriodNotFoundError,
  PeriodScopeError,
  PeriodStaleStateError,
} from "../../../modules/period/index.js";
import {
  ProjectActivityConflictError,
  ProjectActivityDomainError,
  ProjectActivityNotFoundError,
} from "../../../modules/project-activity/index.js";
import { PublicationNotFoundError } from "../../../modules/publication/index.js";
import { ReminderDomainError, ReminderScopeError } from "../../../modules/reminders/index.js";
import {
  LeadFormAccessError,
  LeadFormConstraintError,
  LeadFormDomainError,
  ReopenRequestError,
} from "../../../modules/report-sections/index.js";
import {
  ReportSectionAccessError,
  ReportSectionDomainError,
  ReportSectionNotFoundError,
  SectionVersionConflictError,
} from "../../../modules/report-sections/index.js";
import {
  ReviewAccessError,
  ReviewConstraintError,
  ReviewNotFoundError,
  ReviewVersionConflictError,
} from "../../../modules/review/index.js";
import { WeeklyReportDomainError } from "../../../modules/weekly-report/index.js";
import { DOMAIN_ERROR_CODES, mapDomainError, withDomainErrorMapping } from "./trpc.error-mapper.js";

// Exhaustive coverage: codes hand-typed independently of DOMAIN_ERROR_CODES
// (self-assert would prove nothing). Membership check against the production
// table fails if a class is added/dropped without a matching row here.

describe("mapDomainError — exhaustive domain-error → code coverage", () => {
  const cases = [
    {
      name: "AiProviderConfigurationError",
      make: () => new AiProviderConfigurationError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "AiProviderConflictError",
      make: () => new AiProviderConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "AiProviderNotFoundError",
      make: () => new AiProviderNotFoundError(),
      code: "NOT_FOUND",
      message: "AI provider configuration was not found",
    },
    {
      name: "CredentialCodecError",
      make: () => new CredentialCodecError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "ProviderUrlPolicyError",
      make: () => new ProviderUrlPolicyError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "AiPromptConfigurationError",
      make: () => new AiPromptConfigurationError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "AiPromptConflictError",
      make: () => new AiPromptConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "AiPromptNotFoundError",
      make: () => new AiPromptNotFoundError(),
      code: "NOT_FOUND",
      message: "AI prompt revision was not found",
    },
    {
      name: "SectionVersionConflictError",
      make: () => new SectionVersionConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "ReportSectionNotFoundError",
      make: () => new ReportSectionNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "ReportSectionDomainError",
      make: () => new ReportSectionDomainError("MISSING_CURRENT_ITEM", "m"),
      code: "BAD_REQUEST",
    },
    {
      name: "ReviewAccessError",
      make: () => new ReviewAccessError("m"),
      code: "FORBIDDEN",
    },
    {
      name: "ReviewVersionConflictError",
      make: () => new ReviewVersionConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminAccessError",
      make: () => new AdminAccessError("m"),
      code: "FORBIDDEN",
    },
    {
      name: "ReportSectionAccessError",
      make: () => new ReportSectionAccessError("m"),
      code: "FORBIDDEN",
    },
    {
      name: "LeadFormAccessError",
      make: () => new LeadFormAccessError("m"),
      code: "FORBIDDEN",
    },
    {
      name: "PdfExportDomainError",
      make: () => new PdfExportDomainError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "ArchiveDomainError",
      make: () => new ArchiveDomainError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "ArchiveCursorError",
      make: () => new ArchiveCursorError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "WeeklyReportDomainError",
      make: () => new WeeklyReportDomainError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "LeadFormDomainError",
      make: () => new LeadFormDomainError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "ReopenRequestError",
      make: () => new ReopenRequestError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "LeadFormConstraintError",
      make: () => new LeadFormConstraintError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "CarryOverConflictError",
      make: () => new CarryOverConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "ReminderDomainError",
      make: () => new ReminderDomainError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "CarryOverDomainError",
      make: () => new CarryOverDomainError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "AdminPeriodOverlapError",
      make: () => new AdminPeriodOverlapError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "AdminPeriodNotFoundError",
      make: () => new AdminPeriodNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "PublicationNotFoundError",
      make: () => new PublicationNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "AdminGroupProductConflictError",
      make: () => new AdminGroupProductConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "PeriodScopeError",
      make: () => new PeriodScopeError("m"),
      code: "FORBIDDEN",
    },
    {
      name: "PeriodNotFoundError",
      make: () => new PeriodNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "PeriodAccessError",
      make: () => new PeriodAccessError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "PeriodStaleStateError",
      make: () => new PeriodStaleStateError("m"),
      code: "CONFLICT",
    },
    {
      name: "PeriodLifecycleIntegrityError",
      make: () => new PeriodLifecycleIntegrityError(),
      code: "INTERNAL_SERVER_ERROR",
      message: "Stored period lifecycle is inconsistent.",
    },
    {
      name: "ReviewNotFoundError",
      make: () => new ReviewNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "ReviewConstraintError",
      make: () => new ReviewConstraintError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "ReminderScopeError",
      make: () => new ReminderScopeError("m"),
      code: "FORBIDDEN",
    },
    {
      name: "AdminPeriodAlreadyArchivedError",
      make: () => new AdminPeriodAlreadyArchivedError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminPeriodStaleStateError",
      make: () => new AdminPeriodStaleStateError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminReopenRequestNotFoundError",
      make: () => new AdminReopenRequestNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "AdminReopenRequestAlreadyProcessedError",
      make: () => new AdminReopenRequestAlreadyProcessedError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminSnapshotConflictError",
      make: () => new AdminSnapshotConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminUserConflictError",
      make: () => new AdminUserConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminRecordChangedError",
      make: () => new AdminRecordChangedError(),
      code: "CONFLICT",
      message: ADMIN_RECORD_CHANGED_MESSAGE,
    },
    {
      name: "AdminUserNotFoundError",
      make: () => new AdminUserNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "AdminUserActivityAssignmentConflictError",
      make: () => new AdminUserActivityAssignmentConflictError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminUserPublishedHistoryError",
      make: () => new AdminUserPublishedHistoryError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminSelfLockoutError",
      make: () => new AdminSelfLockoutError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "AdminLastActiveGroupError",
      make: () => new AdminLastActiveGroupError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminLastAdminError",
      make: () => new AdminLastAdminError("m"),
      code: "CONFLICT",
    },
    {
      name: "AdminUserReportingGroupRequiredError",
      make: () => new AdminUserReportingGroupRequiredError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "AdminStageAssignmentNotFoundError",
      make: () => new AdminStageAssignmentNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "AdminStageAssignmentReferenceNotFoundError",
      make: () => new AdminStageAssignmentReferenceNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "ProjectActivityNotFoundError",
      make: () => new ProjectActivityNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "ProjectActivityDomainError",
      make: () => new ProjectActivityDomainError("m"),
      code: "BAD_REQUEST",
    },
    {
      name: "ProjectActivityConflictError",
      make: () => new ProjectActivityConflictError("m"),
      code: "CONFLICT",
    },
    // Validated-UUID P2025 misses on catalog writes — archive of a missing
    // project or reporting group, delete of a missing reminder policy.
    {
      name: "AdminProjectNotFoundError",
      make: () => new AdminProjectNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "AdminReportingGroupNotFoundError",
      make: () => new AdminReportingGroupNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "AdminReminderPolicyNotFoundError",
      make: () => new AdminReminderPolicyNotFoundError("m"),
      code: "NOT_FOUND",
    },
    {
      name: "AdminReminderPolicyConflictError",
      make: () => new AdminReminderPolicyConflictError("m"),
      code: "CONFLICT",
    },
  ] as const;

  it.each(cases)("maps $name → $code", (testCase) => {
    const error = testCase.make();
    const mapped = mapDomainError(error);

    expect(mapped).toBeInstanceOf(TRPCError);
    expect(mapped.code).toBe(testCase.code);
    expect(mapped.message).toBe("message" in testCase ? testCase.message : "m");
    expect(mapped.cause).toBe(error);
  });

  it("covers every domain error class the mapper imports", () => {
    // Class-membership check only (codes stay hand-typed above): every
    // DomainErrorCtor in DOMAIN_ERROR_CODES must have exactly one row above,
    // and every row above must construct a class the table actually maps.
    const mappedCtors = DOMAIN_ERROR_CODES.map(([Ctor]) => Ctor);
    const testedCtors = cases.map((c) => c.make().constructor);

    expect(new Set(testedCtors).size).toBe(testedCtors.length);
    expect(testedCtors).toHaveLength(mappedCtors.length);
    for (const Ctor of mappedCtors) {
      expect(testedCtors).toContain(Ctor);
    }
  });
});

// Period lifecycle failures retain distinct mappings by failure type.

describe("mapDomainError — period lifecycle authz", () => {
  it("maps lifecycle corruption to a fixed internal message", () => {
    const error = Object.assign(new PeriodLifecycleIntegrityError(), {
      persistedValue: "published|archived|secret-user-id",
    });
    const mapped = mapDomainError(error);

    expect(mapped.code).toBe("INTERNAL_SERVER_ERROR");
    expect(mapped.message).toBe("Stored period lifecycle is inconsistent.");
    expect(mapped.message).not.toContain(error.persistedValue);
  });

  it("maps PeriodScopeError to FORBIDDEN, not INTERNAL_SERVER_ERROR", () => {
    const mapped = mapDomainError(new PeriodScopeError("out of scope"));

    expect(mapped.code).toBe("FORBIDDEN");
    expect(mapped.code).not.toBe("INTERNAL_SERVER_ERROR");
  });

  it("maps PeriodNotFoundError to NOT_FOUND, not INTERNAL_SERVER_ERROR", () => {
    const mapped = mapDomainError(new PeriodNotFoundError("missing"));

    expect(mapped.code).toBe("NOT_FOUND");
    expect(mapped.code).not.toBe("INTERNAL_SERVER_ERROR");
  });

  it("leaves PeriodAccessError mapped to BAD_REQUEST (state/policy failures, not internal errors)", () => {
    const mapped = mapDomainError(new PeriodAccessError("already published"));

    expect(mapped.code).toBe("BAD_REQUEST");
    expect(mapped.code).not.toBe("INTERNAL_SERVER_ERROR");
  });

  it("maps a stale period lifecycle write to CONFLICT", () => {
    const mapped = mapDomainError(new PeriodStaleStateError("reload"));

    expect(mapped.code).toBe("CONFLICT");
    expect(mapped.message).toBe("reload");
  });
});

describe("withDomainErrorMapping", () => {
  it("returns a successful resolver result unchanged", async () => {
    await expect(withDomainErrorMapping(() => Promise.resolve({ ok: true }))).resolves.toEqual({
      ok: true,
    });
  });

  it("maps a rejected domain error through the canonical mapper", async () => {
    await expect(
      withDomainErrorMapping(() => Promise.reject(new WeeklyReportDomainError("missing"))),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "missing" });
  });
});

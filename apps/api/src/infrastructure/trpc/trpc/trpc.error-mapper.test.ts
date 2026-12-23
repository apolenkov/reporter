import { TRPCError } from "@trpc/server";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  AdminAccessError,
  AdminPeriodOverlapError,
  AdminRecordChangedError,
  AdminUserNotFoundError,
} from "../../../modules/admin/index.js";
import { ArchiveDomainError } from "../../../modules/archive/index.js";
import { CarryOverDomainError } from "../../../modules/carry-over/index.js";
import { PdfExportDomainError } from "../../../modules/pdf-export/index.js";
import { ReminderDomainError } from "../../../modules/reminders/index.js";
import { LeadFormDomainError, ReopenRequestError } from "../../../modules/report-sections/index.js";
import {
  ReportSectionDomainError,
  ReportSectionNotFoundError,
  SectionVersionConflictError,
} from "../../../modules/report-sections/index.js";
import { ReviewAccessError } from "../../../modules/review/index.js";
import { WeeklyReportDomainError } from "../../../modules/weekly-report/index.js";
import { mapDomainError } from "./trpc.error-mapper.js";

describe("mapDomainError", () => {
  it("returns TRPCError instances unchanged", () => {
    const original = new TRPCError({ code: "NOT_FOUND", message: "Gone" });
    const mapped = mapDomainError(original);

    expect(mapped).toBe(original);
    expect(mapped.code).toBe("NOT_FOUND");
  });

  describe("ReportSectionDomainError -> BAD_REQUEST", () => {
    it("maps SECTION_ALREADY_SUBMITTED to BAD_REQUEST", () => {
      const error = new ReportSectionDomainError(
        "SECTION_ALREADY_SUBMITTED",
        "Submitted sections are read-only.",
      );
      const mapped = mapDomainError(error);

      expect(mapped).toBeInstanceOf(TRPCError);
      expect(mapped.code).toBe("BAD_REQUEST");
      expect(mapped.message).toBe("Submitted sections are read-only.");
    });

    it("maps MISSING_TRAFFIC_LIGHT to BAD_REQUEST", () => {
      const error = new ReportSectionDomainError(
        "MISSING_TRAFFIC_LIGHT",
        "Project X must have a traffic light status.",
      );
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
      expect(mapped.message).toContain("traffic light");
    });

    it("maps MISSING_CURRENT_ITEM to BAD_REQUEST", () => {
      const error = new ReportSectionDomainError(
        "MISSING_CURRENT_ITEM",
        "Project X needs at least one Current Week item.",
      );
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
    });

    it("maps DUPLICATE_CHILD_ROW (a child-write P2002) to BAD_REQUEST", () => {
      const error = new ReportSectionDomainError(
        "DUPLICATE_CHILD_ROW",
        "Could not save the section: a duplicate row was rejected.",
      );
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
    });
  });

  describe("ReportSectionNotFoundError -> NOT_FOUND", () => {
    it("maps a vanished report on a section write to NOT_FOUND, not BAD_REQUEST", () => {
      const error = new ReportSectionNotFoundError("The report no longer exists.");
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("NOT_FOUND");
      expect(mapped.message).toContain("no longer exists");
      expect(mapped.cause).toBe(error);
    });
  });

  describe("SectionVersionConflictError -> CONFLICT", () => {
    it("maps a stale-version section write to CONFLICT, distinct from BAD_REQUEST", () => {
      const error = new SectionVersionConflictError(
        "This section was changed by another save. Reload and try again.",
      );
      const mapped = mapDomainError(error);

      expect(mapped).toBeInstanceOf(TRPCError);
      expect(mapped.code).toBe("CONFLICT");
      expect(mapped.message).toContain("changed by another save");
      expect(mapped.cause).toBe(error);
    });

    it("preserves cause reference", () => {
      const error = new ReportSectionDomainError(
        "MISSING_CURRENT_ITEM",
        "Project X needs at least one Current Week item.",
      );
      const mapped = mapDomainError(error);

      expect(mapped.cause).toBe(error);
    });
  });

  it("maps ReviewAccessError to FORBIDDEN", () => {
    const error = new ReviewAccessError("Head role required.");
    const mapped = mapDomainError(error);

    expect(mapped.code).toBe("FORBIDDEN");
    expect(mapped.message).toBe("Head role required.");
  });

  it("maps AdminAccessError to FORBIDDEN", () => {
    const error = new AdminAccessError("Admin panel is available only to head users.");
    const mapped = mapDomainError(error);

    expect(mapped.code).toBe("FORBIDDEN");
    expect(mapped.message).toContain("head users");
  });

  describe("PdfExportDomainError -> NOT_FOUND", () => {
    it('maps "requires published report" to NOT_FOUND', () => {
      const error = new PdfExportDomainError("PDF export requires a published report.");
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("NOT_FOUND");
    });

    it('maps "job not found" to NOT_FOUND', () => {
      const error = new PdfExportDomainError("PDF export job abc was not found.");
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("NOT_FOUND");
    });
  });

  it("maps ArchiveDomainError to NOT_FOUND", () => {
    const error = new ArchiveDomainError("Archive report xyz was not found.");
    const mapped = mapDomainError(error);

    expect(mapped.code).toBe("NOT_FOUND");
    expect(mapped.message).toContain("not found");
  });

  it("maps WeeklyReportDomainError to NOT_FOUND", () => {
    const error = new WeeklyReportDomainError("Report xyz was not found.");
    const mapped = mapDomainError(error);

    expect(mapped.code).toBe("NOT_FOUND");
    expect(mapped.message).toContain("not found");
    expect(mapped.cause).toBe(error);
  });

  it("maps LeadFormDomainError to NOT_FOUND", () => {
    const error = new LeadFormDomainError("No section found for user in report xyz.");
    const mapped = mapDomainError(error);

    expect(mapped.code).toBe("NOT_FOUND");
    expect(mapped.message).toContain("No section found");
    expect(mapped.cause).toBe(error);
  });

  it("maps ReopenRequestError to BAD_REQUEST (lifecycle/one-pending block)", () => {
    const error = new ReopenRequestError(
      "This period is published; ask Head to reopen the period before editing sections.",
    );
    const mapped = mapDomainError(error);

    expect(mapped.code).toBe("BAD_REQUEST");
    expect(mapped.message).toContain("published");
    expect(mapped.cause).toBe(error);
  });

  // AdminPeriodOverlapError → BAD_REQUEST so the «period already exists»
  // message pipes verbatim to the admin toast.
  describe("AdminPeriodOverlapError -> BAD_REQUEST", () => {
    it("maps overlap error to BAD_REQUEST with the original message", () => {
      const error = new AdminPeriodOverlapError(
        "A period already exists for these dates: 2026-05-04…2026-05-10.",
      );
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
      expect(mapped.message).toBe(
        "A period already exists for these dates: 2026-05-04…2026-05-10.",
      );
      expect(mapped.cause).toBe(error);
    });
  });

  // A targeted activate/deactivate on a missing user id → NOT_FOUND so the
  // admin UI shows a row-removed state, not a generic failure.
  describe("AdminUserNotFoundError -> NOT_FOUND", () => {
    it("maps a missing user write target to NOT_FOUND with the original message", () => {
      const error = new AdminUserNotFoundError("User user-1 was not found.");
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("NOT_FOUND");
      expect(mapped.message).toBe("User user-1 was not found.");
      expect(mapped.cause).toBe(error);
    });
  });

  it("maps AdminRecordChangedError to CONFLICT with the stable message", () => {
    const mapped = mapDomainError(new AdminRecordChangedError());

    expect(mapped).toBeInstanceOf(TRPCError);
    expect(mapped.code).toBe("CONFLICT");
    expect(mapped.message).toBe(ADMIN_RECORD_CHANGED_MESSAGE);
  });

  describe("ReminderDomainError -> BAD_REQUEST", () => {
    it('maps "rule not found" to BAD_REQUEST', () => {
      const error = new ReminderDomainError("Reminder rule abc was not found.");
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
    });

    it('maps "requires active rule" to BAD_REQUEST', () => {
      const error = new ReminderDomainError("Reminder execution requires an active rule.");
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
    });
  });

  describe("CarryOverDomainError -> BAD_REQUEST", () => {
    it('maps "same source and target" to BAD_REQUEST', () => {
      const error = new CarryOverDomainError(
        "Carry-over requires different source and target reports.",
      );
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
    });

    it('maps "requires both sections" to BAD_REQUEST', () => {
      const error = new CarryOverDomainError(
        "Carry-over requires both source and target sections.",
      );
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("BAD_REQUEST");
    });
  });

  describe("unknown errors -> INTERNAL_SERVER_ERROR", () => {
    it("maps generic Error to INTERNAL_SERVER_ERROR", () => {
      const error = new Error("Something unexpected");
      const mapped = mapDomainError(error);

      expect(mapped.code).toBe("INTERNAL_SERVER_ERROR");
      expect(mapped.message).toBe("Unexpected error");
    });

    it("maps string to INTERNAL_SERVER_ERROR", () => {
      const mapped = mapDomainError("string error");

      expect(mapped.code).toBe("INTERNAL_SERVER_ERROR");
    });

    it("maps null to INTERNAL_SERVER_ERROR", () => {
      const mapped = mapDomainError(null);

      expect(mapped.code).toBe("INTERNAL_SERVER_ERROR");
    });

    it("maps undefined to INTERNAL_SERVER_ERROR", () => {
      const mapped = mapDomainError(undefined);

      expect(mapped.code).toBe("INTERNAL_SERVER_ERROR");
    });

    it("maps object to INTERNAL_SERVER_ERROR", () => {
      const mapped = mapDomainError({ code: "CUSTOM", message: "fail" });

      expect(mapped.code).toBe("INTERNAL_SERVER_ERROR");
    });

    it("does not leak internal error details", () => {
      const error = new Error("DB connection string: postgres://user:pass@host/db");
      const mapped = mapDomainError(error);

      expect(mapped.message).toBe("Unexpected error");
      expect(mapped.message).not.toContain("postgres");
    });
  });
});

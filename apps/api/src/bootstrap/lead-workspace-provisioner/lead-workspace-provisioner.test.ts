import type { INestApplication } from "@nestjs/common";
import { appSettingsSchema } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";

const mocks = vi.hoisted(() => ({
  ensureCurrentPeriod: vi.fn(),
  ensureLeadSection: vi.fn(),
  runAutoCarryOverWithRetry: vi.fn(),
}));

vi.mock("../../modules/admin/index.js", () => ({
  SnapshotAdminService: Symbol("SnapshotAdminService"),
}));
vi.mock("../../modules/reminders/index.js", () => ({
  PolicyApplicatorService: Symbol("PolicyApplicatorService"),
}));
vi.mock("../../modules/period/index.js", () => ({
  ensureCurrentPeriod: mocks.ensureCurrentPeriod,
}));
vi.mock("../../modules/report-sections/index.js", () => ({
  ensureLeadSection: mocks.ensureLeadSection,
  ReportSectionDomainError: class ReportSectionDomainError extends Error {},
  ReportSectionNotFoundError: class ReportSectionNotFoundError extends Error {},
}));
vi.mock("../../modules/carry-over/index.js", () => ({
  runAutoCarryOverWithRetry: mocks.runAutoCarryOverWithRetry,
}));

import { ReportSectionNotFoundError } from "../../modules/report-sections/index.js";
import { createProvisionLeadWorkspace } from "./lead-workspace-provisioner.js";

const SETTINGS = appSettingsSchema.parse({
  autoCreatePeriods: true,
  defaultDeadlineDays: 4,
  periodLengthDays: 7,
  workingDays: "mon-fri",
  gracePeriodHours: 24,
  allowLateSubmissions: true,
  autoPublishAfterDeadline: false,
  autoArchiveWeeksAfterPublish: 0,
  defaultTimezone: "Europe/Moscow",
  defaultReminderAudience: "lead-with-draft",
  notificationFromEmail: null,
  notifyLeadOnReturnedSection: false,
  deadlineTime: "18:00",
  allowReopenAfterPublish: true,
  reopenWindowHours: 72,
  unifiedActivityView: false,
});
const USER_ID = "user-1";

function createProvision(): ReturnType<typeof createProvisionLeadWorkspace> {
  const getSettings = vi.fn().mockResolvedValue(SETTINGS);
  const app = { get: vi.fn(() => ({ getSettings })) } as unknown as INestApplication;
  return createProvisionLeadWorkspace({
    app,
    prisma: {} as unknown as PrismaService,
    autoCarryOver: vi.fn(),
  });
}

describe("createProvisionLeadWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("propagates an ensureCurrentPeriod failure without retrying", async () => {
    const provision = createProvision();
    const failure = new ReportSectionNotFoundError("period unavailable");
    mocks.ensureCurrentPeriod.mockRejectedValueOnce(failure);

    await expect(provision(USER_ID)).rejects.toBe(failure);

    expect(mocks.ensureCurrentPeriod).toHaveBeenCalledOnce();
    expect(mocks.ensureLeadSection).not.toHaveBeenCalled();
    expect(mocks.runAutoCarryOverWithRetry).not.toHaveBeenCalled();
  });

  it("retries the period and section steps once when the section target is stale", async () => {
    const provision = createProvision();
    mocks.ensureCurrentPeriod
      .mockResolvedValueOnce({ reportId: "report-1" })
      .mockResolvedValueOnce({ reportId: "report-2" });
    mocks.ensureLeadSection
      .mockRejectedValueOnce(new ReportSectionNotFoundError("stale"))
      .mockResolvedValueOnce({ sectionId: "section-2" });
    mocks.runAutoCarryOverWithRetry.mockResolvedValueOnce(undefined);

    await expect(provision(USER_ID)).resolves.toEqual({
      reportId: "report-2",
      sectionId: "section-2",
    });

    expect(mocks.ensureCurrentPeriod).toHaveBeenCalledTimes(2);
    expect(mocks.ensureLeadSection).toHaveBeenCalledTimes(2);
    expect(mocks.ensureLeadSection).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      "report-2",
      USER_ID,
    );
    expect(mocks.runAutoCarryOverWithRetry).toHaveBeenCalledOnce();
  });
});

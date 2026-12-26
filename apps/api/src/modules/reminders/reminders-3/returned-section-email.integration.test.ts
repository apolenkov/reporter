import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { NO_CORRELATION_ID } from "../../../lib/actor-sentinels.js";
import { createNullLogger } from "../../../lib/logger/logger";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper.js";
import { RemindersPrismaRepository } from "../reminders-2/reminders.prisma-repository.js";
import { RemindersService } from "../reminders-2/reminders.service.js";
import { fakeOrganizationService, schedulerTestEnv } from "../tests/reminders-scheduler-harness.js";
import { RETURNED_SECTION_EMAIL_ACTION_PROCEDURE } from "./returned-section-email.prisma-query.js";

describe("returned-section email (integration)", () => {
  const prisma = createTestPrisma();
  let repo: RemindersPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeAll(() => {
    repo = new RemindersPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  function buildService(queue = { enqueue: vi.fn().mockResolvedValue(undefined) }) {
    return {
      queue,
      service: new RemindersService(
        repo,
        createNullLogger(),
        queue,
        undefined,
        fakeOrganizationService,
        schedulerTestEnv,
      ),
    };
  }

  async function enableSetting(enabled = true): Promise<void> {
    await prisma.appSettings.update({
      where: { id: "singleton" },
      data: { notifyLeadOnReturnedSection: enabled },
    });
  }

  function request(version = 1, overrides: Partial<{ reviewerId: string; reason: string }> = {}) {
    return {
      reportSectionId: testData.section.id,
      reviewerId: overrides.reviewerId ?? testData.head.id,
      sectionVersion: version,
      reason: overrides.reason ?? "Add the missing <owner> & reason",
    };
  }

  // The verdict is committed before the letter is requested, as in the review service.
  async function saveVerdict(
    judgedVersion: number,
    comment: string | null = request().reason,
  ): Promise<void> {
    const key = { reportSectionId: testData.section.id, reviewerId: testData.head.id };
    const verdict = comment === null ? "approved" : "changes_requested";
    await prisma.sectionReview.upsert({
      where: { reportSectionId_reviewerId: key },
      create: { ...key, verdict, judgedVersion, comment },
      update: { verdict, judgedVersion, comment },
    });
  }

  async function returnSection(
    service: RemindersService,
    version = 1,
    reason = request().reason,
  ): Promise<void> {
    await saveVerdict(version, reason);
    await service.requestReturnedSectionEmail(request(version, { reason }));
  }

  async function returnedRows() {
    return prisma.returnedSectionEmail.findMany({
      orderBy: { createdAt: "asc" },
      include: { reportSection: { select: { id: true } } },
    });
  }

  it("stores one outbox row and enqueues the returned-section job without journalling success", async () => {
    await enableSetting();
    const { service, queue } = buildService();

    await service.requestReturnedSectionEmail(request());

    const rows = await returnedRows();
    expect(rows).toHaveLength(1);
    const row = expectDefined(rows[0]);
    expect(row.recipientEmail).toBe(testData.lead.email);
    expect(row.dedupeKey).toBe(`${testData.section.id}:returnedSection:1:${testData.head.id}`);
    expect(row.status).toBe("pending");
    expect(row.queuePayload).toMatchObject({
      contractVersion: 1,
      kind: "returnedSection",
      leadName: testData.lead.name,
      reviewerName: testData.head.name,
      reportPeriod: "2026-04-07 → 2026-04-13",
      reason: request().reason,
      organization: { shortName: "Demo", fullName: "Example Software Department" },
    });
    expect(queue.enqueue).toHaveBeenCalledWith(
      row.id,
      expect.objectContaining({
        executionId: row.id,
        kind: "returnedSection",
        recipientEmail: testData.lead.email,
      }),
      { context: {} },
    );
    expect(await actionForLetter()).toBeNull();
  });

  async function actionForLetter() {
    return prisma.userActionLog.findFirst({
      where: { procedure: RETURNED_SECTION_EMAIL_ACTION_PROCEDURE },
    });
  }

  it("journals the letter success only after the send, not after the enqueue", async () => {
    await enableSetting();
    const { service } = buildService();
    await returnSection(service);
    const row = expectDefined((await returnedRows())[0]);

    // Queued proves nothing: the success record must not exist yet.
    expect(await actionForLetter()).toBeNull();

    await service.claimReturnedSectionEmailForSending(row.id);
    await service.markReturnedSectionEmailSent(row.id);

    const action = expectDefined(await actionForLetter());
    expect(action).toMatchObject({
      userId: testData.head.id,
      role: "head",
      targetId: testData.section.id,
      status: "success",
      correlationId: NO_CORRELATION_ID,
    });
  });

  it("journals one success per row however often the same return is repeated", async () => {
    await enableSetting();
    const { service } = buildService();
    await returnSection(service);
    const row = expectDefined((await returnedRows())[0]);
    await service.claimReturnedSectionEmailForSending(row.id);
    await service.markReturnedSectionEmailSent(row.id);

    await returnSection(service, 1, "Even newer reason.");

    expect(await prisma.userActionLog.count({ where: { status: "success" } })).toBe(1);
  });

  it("deduplicates the same return and sends a new letter after a new section version", async () => {
    await enableSetting();
    const { service, queue } = buildService();

    await service.requestReturnedSectionEmail(request(1));
    await service.requestReturnedSectionEmail(request(1));
    expect(await returnedRows()).toHaveLength(1);
    expect(queue.enqueue).toHaveBeenCalledTimes(1);

    await prisma.reportSection.update({
      where: { id: testData.section.id },
      data: { version: { increment: 1 } },
    });
    await service.requestReturnedSectionEmail(request(2));

    expect(await returnedRows()).toHaveLength(2);
    expect(queue.enqueue).toHaveBeenCalledTimes(2);
  });

  it("does not create a row while the setting is off or the recipient is ineligible", async () => {
    const { service, queue } = buildService();

    await service.requestReturnedSectionEmail(request());
    expect(await returnedRows()).toHaveLength(0);

    await enableSetting();
    await service.requestReturnedSectionEmail(request(1, { reviewerId: testData.lead.id }));
    expect(await returnedRows()).toHaveLength(0);

    await prisma.user.update({
      where: { id: testData.lead.id },
      data: { isActive: false },
    });
    await service.requestReturnedSectionEmail(request());
    expect(await returnedRows()).toHaveLength(0);

    await prisma.user.update({
      where: { id: testData.lead.id },
      data: { isActive: true, email: " ".repeat(3) },
    });
    await service.requestReturnedSectionEmail(request());
    expect(await returnedRows()).toHaveLength(0);
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it("claims once, marks sent and skips a row when the section is submitted again", async () => {
    await enableSetting();
    const { service, queue } = buildService();
    await returnSection(service);
    const row = expectDefined((await returnedRows())[0]);

    const claimed = await service.claimReturnedSectionEmailForSending(row.id);
    expect(claimed).toMatchObject({
      executionId: row.id,
      kind: "returnedSection",
      recipientEmail: testData.lead.email,
    });
    expect(await service.claimReturnedSectionEmailForSending(row.id)).toBeNull();
    await service.markReturnedSectionEmailSent(row.id);
    expect(expectDefined(await findRow(row.id)).status).toBe("sent");

    await returnSection(service, 2);
    const second = expectDefined(
      await prisma.returnedSectionEmail.findFirst({
        where: { sectionVersion: 2 },
      }),
    );
    await prisma.reportSection.update({
      where: { id: testData.section.id },
      data: { status: "submitted", submittedAt: new Date() },
    });
    expect(await service.claimReturnedSectionEmailForSending(second.id)).toBeNull();
    expect(await findRow(second.id)).toBeNull();
    expect(queue.enqueue).toHaveBeenCalledTimes(2);
  });

  async function queueFirstReturn() {
    await enableSetting();
    const { service, queue } = buildService();
    await returnSection(service);
    return { service, queue, row: expectDefined((await returnedRows())[0]) };
  }

  async function findRow(id: string) {
    return prisma.returnedSectionEmail.findUnique({ where: { id } });
  }

  it("sends to the address the reporter has when the letter is claimed", async () => {
    const { service, row } = await queueFirstReturn();
    await prisma.user.update({
      where: { id: testData.lead.id },
      data: { email: "new.lead@example.test" },
    });

    expect(await service.claimReturnedSectionEmailForSending(row.id)).toMatchObject({
      recipientEmail: "new.lead@example.test",
    });
    expect(expectDefined(await findRow(row.id)).recipientEmail).toBe("new.lead@example.test");
  });

  it("drops the first letter once a later return has its own", async () => {
    const { service, row } = await queueFirstReturn();
    await returnSection(service, 2);

    expect(await service.claimReturnedSectionEmailForSending(row.id)).toBeNull();
    expect(await findRow(row.id)).toBeNull();
    expect(await returnedRows()).toHaveLength(1);
  });

  it("drops a letter when a later return left no letter of its own", async () => {
    const { service, row } = await queueFirstReturn();
    await saveVerdict(2);

    expect(await service.claimReturnedSectionEmailForSending(row.id)).toBeNull();
    expect(await findRow(row.id)).toBeNull();
  });

  it("drops a letter once the resubmitted section was approved and is a draft again", async () => {
    const { service, row } = await queueFirstReturn();
    await saveVerdict(2, null);

    expect(await service.claimReturnedSectionEmailForSending(row.id)).toBeNull();
    expect(await findRow(row.id)).toBeNull();
  });

  it("sends the newest reason when a failed return is repeated", async () => {
    const { service, queue, row } = await queueFirstReturn();
    await service.claimReturnedSectionEmailForSending(row.id);
    await service.markReturnedSectionEmailFailed(row.id, "SMTP down");

    await returnSection(service, 1, "Add the due date.");

    expect(queue.enqueue).toHaveBeenLastCalledWith(
      row.id,
      expect.objectContaining({ reason: "Add the due date." }),
      { context: {}, replaceTerminal: true },
    );
    expect(await service.claimReturnedSectionEmailForSending(row.id)).toMatchObject({
      reason: "Add the due date.",
    });
  });

  it("drops a waiting letter when the setting is switched off", async () => {
    const { service, row } = await queueFirstReturn();
    await enableSetting(false);

    expect(await service.claimReturnedSectionEmailForSending(row.id)).toBeNull();
    expect(await findRow(row.id)).toBeNull();
  });

  it("records a terminal failure and releases an intermediate sending claim", async () => {
    const { service, row } = await queueFirstReturn();

    await service.claimReturnedSectionEmailForSending(row.id);
    await service.releaseReturnedSectionEmailClaim(row.id);
    expect(expectDefined(await findRow(row.id)).status).toBe("pending");

    await service.claimReturnedSectionEmailForSending(row.id);
    await service.markReturnedSectionEmailFailed(row.id, "SMTP down");
    const failed = expectDefined(await findRow(row.id));
    expect(failed.status).toBe("failed");
    expect(failed.error).toBe("SMTP down");
  });
});

import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createAuditLogger } from "../../lib/audit-logger";
import { createNullLogger } from "../../lib/logger";
import type { TrpcContext } from "./trpc.context";
import {
  anyRoleProcedure,
  headProcedure,
  router as testTrpcRouter,
} from "./trpc.middleware";

describe("pdfExportGuard — PDF synthetic session restrictions", () => {
  // A tiny router over the same procedure helpers exercises the guard
  // end-to-end without spinning up the full app router.
  const testRouter = testTrpcRouter({
    weeklyReport: testTrpcRouter({
      get: anyRoleProcedure
        .input(z.object({ reportId: z.string() }))
        .query(({ input }) => ({ reportId: input.reportId, ok: true })),
      list: anyRoleProcedure.query(() => ({ ok: true })),
    }),
    archive: testTrpcRouter({
      detail: anyRoleProcedure
        .input(z.object({ reportId: z.string() }))
        .query(({ input }) => ({ reportId: input.reportId, ok: true })),
      list: anyRoleProcedure.query(() => ({ ok: true })),
    }),
    admin: testTrpcRouter({
      users: headProcedure.query(() => ({ ok: true })),
    }),
    pdfExport: testTrpcRouter({
      render: anyRoleProcedure
        .input(z.object({ reportId: z.string(), jobId: z.string() }))
        .query(({ input }) => ({
          reportId: input.reportId,
          jobId: input.jobId,
        })),
    }),
  });

  function makePdfCtx(
    reportId: string,
    pdfJobId = "bbbbbbbb-2222-4333-8444-bbbbbbbbbbbb",
  ): TrpcContext {
    return {
      session: {
        userId: "a0000000-0000-4000-8000-00000000fdb0",
        email: "pdf-worker@internal.weeklyreport.local",
        name: "PDF Worker",
        role: "viewer",
        activeReportId: reportId,
        activeReportSectionId: null,
      },
      logger: createNullLogger(),
      auditLogger: createAuditLogger(createNullLogger()),
      ip: "pdf-worker",
      isPdfExport: true,
      pdfReportId: reportId,
      pdfJobId,
    };
  }

  it("PDF session can call weeklyReport.get for its own reportId", async () => {
    const reportId = "99999999-2222-4333-8444-cccccccccccc";
    const caller = testRouter.createCaller(makePdfCtx(reportId));

    const result = await caller.weeklyReport.get({ reportId });
    expect(result).toEqual({ reportId, ok: true });
  });

  it("PDF session can call archive.detail for its own reportId", async () => {
    const reportId = "99999999-2222-4333-8444-dddddddddddd";
    const caller = testRouter.createCaller(makePdfCtx(reportId));

    const result = await caller.archive.detail({ reportId });
    expect(result).toEqual({ reportId, ok: true });
  });

  it("PDF session render requires both the bound reportId and jobId", async () => {
    const reportId = "99999999-2222-4333-8444-111111111111";
    const jobId = "bbbbbbbb-2222-4333-8444-bbbbbbbbbbbb";
    const caller = testRouter.createCaller(makePdfCtx(reportId, jobId));

    await expect(caller.pdfExport.render({ reportId, jobId })).resolves.toEqual(
      {
        reportId,
        jobId,
      },
    );
    await expect(
      caller.pdfExport.render({
        reportId: "99999999-2222-4333-8444-222222222222",
        jobId,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.pdfExport.render({
        reportId,
        jobId: "bbbbbbbb-2222-4333-8444-cccccccccccc",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("PDF session for reportId=X CANNOT access weeklyReport.get for reportId=Y", async () => {
    const ctxReportId = "aaaaaaaa-2222-4333-8444-aaaaaaaaaaaa";
    const otherReportId = "bbbbbbbb-2222-4333-8444-bbbbbbbbbbbb";
    const caller = testRouter.createCaller(makePdfCtx(ctxReportId));

    await expect(
      caller.weeklyReport.get({ reportId: otherReportId }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("PDF session throws FORBIDDEN for non-allowlisted procedures (admin.users)", async () => {
    const reportId = "99999999-2222-4333-8444-eeeeeeeeeeee";
    const caller = testRouter.createCaller(makePdfCtx(reportId));

    await expect(caller.admin.users()).rejects.toBeInstanceOf(TRPCError);
    await expect(caller.admin.users()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("PDF session throws FORBIDDEN for procedures outside the allowlist (weeklyReport.list)", async () => {
    const reportId = "99999999-2222-4333-8444-ffffffffffff";
    const caller = testRouter.createCaller(makePdfCtx(reportId));

    await expect(caller.weeklyReport.list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("PDF session throws FORBIDDEN if input has no reportId field", async () => {
    const reportId = "99999999-2222-4333-8444-aaaaaaaaaaab";
    const caller = testRouter.createCaller(makePdfCtx(reportId));

    await expect(caller.archive.list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("non-PDF session (isPdfExport=false) is unaffected — head can call admin.users", async () => {
    const headCtx: TrpcContext = {
      session: {
        userId: "a0000000-0000-4000-8000-000000000099",
        email: "head@test.local",
        name: "Head",
        role: "head",
        activeReportId: null,
        activeReportSectionId: null,
      },
      logger: createNullLogger(),
      auditLogger: createAuditLogger(createNullLogger()),
      ip: "test",
      isPdfExport: false,
      pdfReportId: null,
    };
    const caller = testRouter.createCaller(headCtx);

    const result = await caller.admin.users();
    expect(result).toEqual({ ok: true });
  });
});

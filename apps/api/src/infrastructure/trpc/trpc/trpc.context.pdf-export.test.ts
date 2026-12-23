import type { INestApplication } from "@nestjs/common";
import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import { SessionRevocationService } from "../../../modules/admin/index.js";
import { PrismaService } from "../../prisma/prisma.service";
import {
  createContextFactory,
  GRANTED_GROUP_ID,
  HEAD_REQUESTER_ID,
  makeReq,
  type MockNestApp,
  PDF_JOB_ID,
  PDF_SECRET,
  type RequesterUser,
  SESSION_SECRET,
  TEST_REPORT_ID,
  VIEWER_REQUESTER_ID,
} from "../reports-compiled-history-viewer/trpc.context.pdf-export.fixtures.js";
import { headProcedure, router as testTrpcRouter } from "./trpc.middleware";

function makePrismaStub() {
  return {
    reportSection: {
      findFirst: vi.fn(() => Promise.resolve(null)),
    },
    // isActive check on createContextFactory.
    user: {
      findUnique: vi.fn(() =>
        Promise.resolve({
          isActive: true,
          role: "head",
          reportingGroupId: null,
        }),
      ),
    },
    // PDF-token paths short-circuit before this stub; the regular-JWT test
    // below does hydrate `session.organization` from it.
    organization: {
      findUnique: vi.fn(() =>
        Promise.resolve({
          shortName: "Demo",
          fullName: "Example Software Department",
        }),
      ),
      upsert: vi.fn(() =>
        Promise.resolve({
          shortName: "Demo",
          fullName: "Example Software Department",
        }),
      ),
    },
    appSettings: {
      findUnique: vi.fn(() => Promise.resolve({ defaultTimezone: "Europe/Moscow" })),
    },
  };
}

function makeAppHarness(prisma: object): {
  app: INestApplication;
  get: ReturnType<typeof vi.fn>;
  sessionRevocation: { isRevoked: ReturnType<typeof vi.fn> };
} {
  const sessionRevocation = {
    isRevoked: vi.fn(() => Promise.resolve(false)),
  };
  const get = vi.fn((token: unknown) =>
    token === SessionRevocationService ? sessionRevocation : prisma,
  );
  const app: MockNestApp = {
    get,
  };
  return {
    app: app as unknown as INestApplication,
    get,
    sessionRevocation,
  };
}

function makeApp(prisma: object): INestApplication {
  return makeAppHarness(prisma).app;
}

describe("createContextFactory — PDF JWT verifier path", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_JWT_SECRET", SESSION_SECRET);
    vi.stubEnv("PDF_EXPORT_JWT_SECRET", PDF_SECRET);
    vi.stubEnv("AUTH_DEV_MODE", "false");
    vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "false");
    vi.stubEnv("NODE_ENV", "test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("resolves the DI-managed session-revocation singleton", () => {
    const harness = makeAppHarness(makePrismaStub());

    createContextFactory(harness.app, createNullLogger());

    expect(harness.get).toHaveBeenCalledWith(PrismaService);
    expect(harness.get).toHaveBeenCalledWith(SessionRevocationService);
  });

  it("PDF JWT signed with the correct secret but missing kind claim → falls through to session=null", async () => {
    // A regular session JWT (signed with SESSION_SECRET, full claim shape)
    // would not pass the PDF verifier even if the secrets accidentally
    // matched — kind disambiguation is the design contract.
    const tokenWithoutKind = jwt.sign({ reportId: TEST_REPORT_ID }, PDF_SECRET, {
      expiresIn: "5m",
    });

    const factory = createContextFactory(makeApp(makePrismaStub()), createNullLogger());
    const ctx = await factory(makeReq(tokenWithoutKind));

    expect(ctx.session).toBeNull();
    expect(ctx.isPdfExport).toBe(false);
    expect(ctx.pdfReportId).toBeNull();
  });

  it("garbage cookie token → session=null without DEV_SESSION fallthrough", async () => {
    const factory = createContextFactory(makeApp(makePrismaStub()), createNullLogger());
    const ctx = await factory(makeReq("not-a-real-jwt"));

    expect(ctx.session).toBeNull();
    expect(ctx.isPdfExport).toBe(false);
  });

  it("PDF JWT signed with the WRONG secret → rejected, session=null", async () => {
    const token = jwt.sign(
      {
        reportId: TEST_REPORT_ID,
        jobId: PDF_JOB_ID,
        kind: "pdf-export",
        requestedBy: "11111111-2222-4333-8444-aaaaaaaaaaaa",
      },
      "a-different-secret-32-chars-or-more-haha",
      { expiresIn: "5m" },
    );

    const factory = createContextFactory(makeApp(makePrismaStub()), createNullLogger());
    const ctx = await factory(makeReq(token));

    expect(ctx.session).toBeNull();
    expect(ctx.isPdfExport).toBe(false);
  });

  it("expired PDF JWT → rejected, session=null", async () => {
    const token = jwt.sign({ reportId: TEST_REPORT_ID, kind: "pdf-export" }, PDF_SECRET, {
      expiresIn: "-1s",
    });

    const factory = createContextFactory(makeApp(makePrismaStub()), createNullLogger());
    const ctx = await factory(makeReq(token));

    expect(ctx.session).toBeNull();
    expect(ctx.isPdfExport).toBe(false);
  });

  it("regular session JWT still verifies via the session path FIRST and yields isPdfExport=false", async () => {
    const sessionToken = jwt.sign(
      {
        userId: "11111111-2222-4333-8444-aaaaaaaaaaaa",
        email: "head@test.local",
        name: "Head",
        role: "head",
        activeReportId: null,
        activeReportSectionId: null,
      },
      SESSION_SECRET,
      { expiresIn: "1h" },
    );

    const factory = createContextFactory(makeApp(makePrismaStub()), createNullLogger());
    const ctx = await factory(makeReq(sessionToken));

    expect(ctx.session).not.toBeNull();
    expect(ctx.session?.role).toBe("head");
    expect(ctx.isPdfExport).toBe(false);
    expect(ctx.pdfReportId).toBeNull();
    expect(ctx.session?.organization).toEqual({
      shortName: "Demo",
      fullName: "Example Software Department",
      timeZone: "Europe/Moscow",
    });
  });
});

function makeRequesterPrisma(user: RequesterUser | null) {
  return {
    reportSection: {
      findFirst: vi.fn(() => Promise.resolve(null)),
    },
    user: {
      findUnique: vi.fn(() => Promise.resolve(user && { ...user, isActive: true })),
    },
    viewerGroupAccess: {
      findMany: vi.fn(() => Promise.resolve([{ groupId: GRANTED_GROUP_ID }])),
    },
    reportingGroup: {
      findUnique: vi.fn(() => Promise.resolve({ name: "Software Development" })),
    },
    organization: {
      findUnique: vi.fn(() =>
        Promise.resolve({
          shortName: "Demo",
          fullName: "Example Software Department",
        }),
      ),
      upsert: vi.fn(() =>
        Promise.resolve({
          shortName: "Demo",
          fullName: "Example Software Department",
        }),
      ),
    },
    appSettings: {
      findUnique: vi.fn(() => Promise.resolve({ defaultTimezone: "Europe/Moscow" })),
    },
  };
}

describe("createContextFactory — PDF JWT be-the-requester scope", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_JWT_SECRET", SESSION_SECRET);
    vi.stubEnv("PDF_EXPORT_JWT_SECRET", PDF_SECRET);
    vi.stubEnv("AUTH_DEV_MODE", "false");
    vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "false");
    vi.stubEnv("NODE_ENV", "test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("head requester → session rebuilt AS head (full-report scope), isPdfExport stays true", async () => {
    vi.stubEnv("AUTH_DEV_MODE", "true");
    const token = jwt.sign(
      {
        reportId: TEST_REPORT_ID,
        jobId: PDF_JOB_ID,
        kind: "pdf-export",
        requestedBy: HEAD_REQUESTER_ID,
      },
      PDF_SECRET,
      { expiresIn: "5m" },
    );
    const prisma = makeRequesterPrisma({
      id: HEAD_REQUESTER_ID,
      email: "head@weeklyreport.local",
      name: "Demo Head",
      role: "head",
      reportingGroupId: GRANTED_GROUP_ID,
    });

    const factory = createContextFactory(makeApp(prisma), createNullLogger());
    const ctx = await factory(makeReq(token));

    // The render session is the head — group-scoping yields the FULL report,
    // not the empty viewer slice.
    expect(ctx.session?.role).toBe("head");
    expect(ctx.session?.userId).toBe(HEAD_REQUESTER_ID);
    expect(ctx.session?.activeReportId).toBe(TEST_REPORT_ID);
    // Guard still binds the read-only allowlist to this reportId.
    expect(ctx.isPdfExport).toBe(true);
    expect(ctx.pdfReportId).toBe(TEST_REPORT_ID);
  });

  it("viewer requester → session rebuilt AS viewer WITH hydrated group access (scoped, NOT empty)", async () => {
    vi.stubEnv("AUTH_DEV_MODE", "true");
    // Viewer export is scoped to granted groups (non-empty), not all-access.
    const token = jwt.sign(
      {
        reportId: TEST_REPORT_ID,
        jobId: PDF_JOB_ID,
        kind: "pdf-export",
        requestedBy: VIEWER_REQUESTER_ID,
      },
      PDF_SECRET,
      { expiresIn: "5m" },
    );
    const prisma = makeRequesterPrisma({
      id: VIEWER_REQUESTER_ID,
      email: "viewer@weeklyreport.local",
      name: "Дарья В.",
      role: "viewer",
      reportingGroupId: null,
    });

    const factory = createContextFactory(makeApp(prisma), createNullLogger());
    const ctx = await factory(makeReq(token));

    expect(ctx.session?.role).toBe("viewer");
    expect(ctx.session?.userId).toBe(VIEWER_REQUESTER_ID);
    // hydrateViewerGroupAccess ran → the snapshot filter sees the viewer's
    // granted groups, so the export renders their sections (not zero).
    expect(ctx.session?.viewerGroupAccess).toEqual([GRANTED_GROUP_ID]);
    expect(ctx.isPdfExport).toBe(true);
  });

  it("requester no longer exists → fail closed (session null, isPdfExport false)", async () => {
    const token = jwt.sign(
      {
        reportId: TEST_REPORT_ID,
        jobId: PDF_JOB_ID,
        kind: "pdf-export",
        requestedBy: "a9999999-9999-4999-8999-999999999999",
      },
      PDF_SECRET,
      { expiresIn: "5m" },
    );
    const prisma = makeRequesterPrisma(null);

    const factory = createContextFactory(makeApp(prisma), createNullLogger());
    const ctx = await factory(makeReq(token));

    expect(ctx.session).toBeNull();
    expect(ctx.isPdfExport).toBe(false);
    expect(ctx.pdfReportId).toBeNull();
  });

  it.each(["missing", "inactive", "revoked"] as const)(
    "denied %s PDF requester cannot obtain the ordinary dev identity",
    async (denial) => {
      vi.stubEnv("AUTH_DEV_MODE", "true");
      const prisma = makeRequesterPrisma(null);
      if (denial === "inactive") {
        prisma.user.findUnique.mockResolvedValue({
          id: HEAD_REQUESTER_ID,
          email: "head@test.local",
          name: "Head",
          role: "head",
          reportingGroupId: null,
          isActive: false,
        });
      }
      const harness = makeAppHarness(prisma);
      if (denial === "revoked") {
        harness.sessionRevocation.isRevoked.mockResolvedValue(true);
      }
      const factory = createContextFactory(harness.app, createNullLogger());
      const protectedRouter = testTrpcRouter({
        admin: testTrpcRouter({
          users: headProcedure.query(() => ({ ok: true })),
        }),
      });
      // The permitted anonymous dev path is a control for the same factory.
      const ordinaryDev = await factory(makeReq());
      await expect(protectedRouter.createCaller(ordinaryDev).admin.users()).resolves.toEqual({
        ok: true,
      });
      const invalidDev = await factory(makeReq("not-a-real-jwt"));
      await expect(protectedRouter.createCaller(invalidDev).admin.users()).resolves.toEqual({
        ok: true,
      });
      const token = jwt.sign(
        {
          reportId: TEST_REPORT_ID,
          jobId: PDF_JOB_ID,
          kind: "pdf-export",
          requestedBy: HEAD_REQUESTER_ID,
        },
        PDF_SECRET,
        { expiresIn: "5m" },
      );
      const denied = await factory(makeReq(token));
      await expect(protectedRouter.createCaller(denied).admin.users()).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
      expect(denied.session).toBeNull();
    },
  );

  it("propagates an auth-dependency read failure instead of degrading to an anonymous session", async () => {
    vi.stubEnv("AUTH_DEV_MODE", "true");
    const token = jwt.sign(
      {
        reportId: TEST_REPORT_ID,
        jobId: PDF_JOB_ID,
        kind: "pdf-export",
        requestedBy: HEAD_REQUESTER_ID,
      },
      PDF_SECRET,
      { expiresIn: "5m" },
    );
    const databaseError = new Error("database unavailable");
    const prisma = makeRequesterPrisma(null);
    // isUserAccessBarred runs first inside buildPdfExportSession; its Prisma
    // read failing is a server fault that must propagate, not map to null.
    prisma.user.findUnique.mockRejectedValueOnce(databaseError);

    const factory = createContextFactory(makeApp(prisma), createNullLogger());

    await expect(factory(makeReq(token))).rejects.toBe(databaseError);
  });
});

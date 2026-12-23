import { createReadStream, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  AUTH_COOKIE_NAME,
  publishedReportSnapshotSchema,
  type UserSession,
} from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { type AppLogger, createNullLogger } from "../../lib/logger/logger";
import { canReadReport } from "../../test-utils/prisma-test-helper/report-read-access.js";
import { makeReportSectionReadModel } from "../../test-utils/prisma-test-helper/report-section-fixtures.js";
import { createAuthController } from "../auth/index.js";
import { handlePdfDownload, type PdfDownloadDeps } from "./pdf-export.download-handler";
import {
  artifactName,
  asResponse,
  completedJob,
  headSession,
  JOB_ID,
  makePrisma,
  makeReq,
  MockResponse,
  ownedStreams,
  PDF_SECRET,
  REPORT_ID,
  SESSION_SECRET,
  viewerSession,
} from "./pdf-export.download-handler.fixtures.js";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    createReadStream: vi.fn(actual.createReadStream),
  };
});

function writeArtifact(generation: number, bytes: string | Buffer): void {
  writeFileSync(join(fixturePaths.pdfDir, artifactName(generation)), bytes);
}

const fixturePaths = { pdfDir: "", fixtureRoot: "" };
const realFs = await vi.importActual<typeof import("node:fs")>("node:fs");

function failNextRead(): void {
  vi.mocked(createReadStream).mockImplementationOnce((path, options) => {
    const stream = realFs.createReadStream(path, options);
    ownedStreams.push(stream);
    stream._read = () => stream.destroy(new Error("read failed"));
    return stream;
  });
}

function makeDeps(overrides: Partial<PdfDownloadDeps> = {}): PdfDownloadDeps {
  return {
    prisma: makePrisma(),
    pdfDir: fixturePaths.pdfDir,
    sessionCookieName: AUTH_COOKIE_NAME,
    verifySessionToken: () => headSession,
    sessionRevocation: { isRevoked: () => Promise.resolve(false) },
    logger: createNullLogger(),
    ...overrides,
  };
}

beforeEach(() => {
  fixturePaths.fixtureRoot = mkdtempSync(join(tmpdir(), "pdf-handler-"));
  fixturePaths.pdfDir = join(fixturePaths.fixtureRoot, "artifacts");
  mkdirSync(fixturePaths.pdfDir);
  vi.mocked(createReadStream).mockImplementation((path, options) => {
    const stream = realFs.createReadStream(path, options);
    ownedStreams.push(stream);
    return stream;
  });
  vi.stubEnv("AUTH_JWT_SECRET", SESSION_SECRET);
  vi.stubEnv("PDF_EXPORT_JWT_SECRET", PDF_SECRET);
});

afterEach(async () => {
  await Promise.all(
    ownedStreams.splice(0).map(async (stream) => {
      if (stream.closed) return;
      const closed = new Promise<void>((resolve) => stream.once("close", resolve));
      stream.destroy();
      await closed;
    }),
  );
  rmSync(fixturePaths.fixtureRoot, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("handlePdfDownload", () => {
  it("dev-mode does not authorize a download (401 on an invalid token even with AUTH_DEV_MODE=true)", async () => {
    vi.stubEnv("AUTH_DEV_MODE", "true");
    const authController = createAuthController(process.env);
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "not-a-jwt" }),
      asResponse(res),
      makeDeps({
        verifySessionToken: (token) => authController.verifySessionToken(token),
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
      }),
    );

    expect(res.statusCode).toBe(401);
  });

  it("returns 500 when the PDF read fails before headers are sent", async () => {
    writeArtifact(1, "PDF-BYTES");
    failNextRead();
    const res = new MockResponse();
    const finished = new Promise<void>((resolve) => {
      res.on("finish", resolve);
    });

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
      }),
    );
    await finished;

    expect(res.statusCode).toBe(500);
    expect(res.writableEnded).toBe(true);
  });

  it("destroys the response when the PDF read fails after headers were sent", async () => {
    writeArtifact(1, "PDF-BYTES");
    failNextRead();
    const res = new MockResponse();
    res.headersSent = true;
    const closed = new Promise<void>((resolve) => {
      res.on("close", resolve);
    });

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
      }),
    );
    await closed;

    expect(res.statusCode).toBe(200);
    expect(res.destroyed).toBe(true);
  });

  it("logs a PDF stream failure with the job id (observable, not silent)", async () => {
    writeArtifact(1, "PDF-BYTES");
    failNextRead();
    const error = vi.fn();
    const logger = { error, child: () => logger } as unknown as AppLogger;
    const res = new MockResponse();
    const finished = new Promise<void>((resolve) => {
      res.on("finish", resolve);
    });

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        logger,
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
      }),
    );
    await finished;

    expect(error).toHaveBeenCalledWith(
      "pdf stream read failed",
      expect.objectContaining({ jobId: JOB_ID, error: "read failed" }),
    );
  });
});

describe("report-read-access canReadReport", () => {
  const GROUP_ID = "33333333-3333-4333-8333-333333333333";
  const AUTHOR_ID = "44444444-4444-4444-8444-444444444444";
  const SECTION_ID = "55555555-5555-4555-8555-555555555555";

  function publishedReportRow() {
    const publishedAt = new Date("2026-04-18T18:00:00.000Z");
    return {
      id: REPORT_ID,
      status: "published",
      periodStatus: "published",
      publishedSnapshot: publishedReportSnapshotSchema.parse({
        reportId: REPORT_ID,
        periodStart: new Date("2026-04-14T00:00:00.000Z"),
        periodEnd: new Date("2026-04-18T00:00:00.000Z"),
        deadline: null,
        status: "published",
        publishedAt,
        publishedById: null,
        publishedByName: "system",
        portfolioOverview: {
          status: "green",
          totals: { green: 0, yellow: 0, red: 0 },
        },
        sections: [
          {
            ...makeReportSectionReadModel({
              reportSectionId: SECTION_ID,
              reportId: REPORT_ID,
              authorId: AUTHOR_ID,
            }),
            groupId: GROUP_ID,
            groupName: "Frozen Group",
          },
        ],
      }),
    };
  }

  it("authorizes a viewer from frozen section ownership without a live-section query", async () => {
    const findUnique = vi.fn(() => Promise.resolve(publishedReportRow()));
    const findFirst = vi.fn();
    const prisma = {
      report: { findUnique, findFirst },
    } as unknown as PrismaService;
    const viewer: UserSession = {
      ...viewerSession,
      viewerGroupAccess: [GROUP_ID],
    };

    const allowed = await canReadReport(viewer, REPORT_ID, prisma);

    expect(allowed).toBe(true);
    expect(findUnique).toHaveBeenCalledOnce();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("denies an empty-access viewer from the same frozen snapshot", async () => {
    const findUnique = vi.fn(() => Promise.resolve(publishedReportRow()));
    const findFirst = vi.fn();
    const prisma = {
      report: { findUnique, findFirst },
    } as unknown as PrismaService;
    const viewer: UserSession = { ...viewerSession, viewerGroupAccess: [] };

    const allowed = await canReadReport(viewer, REPORT_ID, prisma);

    expect(allowed).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("authorizes an admin only after validating the published snapshot", async () => {
    const findUnique = vi.fn(() => Promise.resolve(publishedReportRow()));
    const prisma = { report: { findUnique } } as unknown as PrismaService;
    const admin: UserSession = { ...headSession, role: "admin" };

    expect(await canReadReport(admin, REPORT_ID, prisma)).toBe(true);
    expect(findUnique).toHaveBeenCalled();
  });
});

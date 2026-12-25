import { once } from "node:events";
import {
  chmodSync,
  createReadStream,
  fstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { AUTH_COOKIE_NAME } from "@weeklyreport/shared";
import type { Request } from "express";
import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../lib/logger/logger";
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

// Every test gets an empty folder at this path.
const fixtureRoot = mkdtempSync(join(tmpdir(), "pdf-handler-"));
const pdfDir = join(fixtureRoot, "artifacts");

function writeArtifact(generation: number, bytes: string | Buffer): void {
  writeFileSync(join(pdfDir, artifactName(generation)), bytes);
}

const realFs = await vi.importActual<typeof import("node:fs")>("node:fs");

function makeDeps(overrides: Partial<PdfDownloadDeps> = {}): PdfDownloadDeps {
  return {
    prisma: makePrisma(),
    pdfDir,
    sessionCookieName: AUTH_COOKIE_NAME,
    verifySessionToken: () => headSession,
    sessionRevocation: { isRevoked: () => Promise.resolve(false) },
    logger: createNullLogger(),
    ...overrides,
  };
}

// The readable the handler opened and the file descriptor it was given.
function ownedReadable() {
  const stream = ownedStreams[0];
  const options = vi.mocked(createReadStream).mock.calls[0]?.[1];
  const fd = options && typeof options === "object" ? options.fd : undefined;
  if (!stream || typeof fd !== "number") {
    throw new Error("Expected an owned file readable and descriptor");
  }
  return { stream, fd };
}

beforeEach(() => {
  mkdirSync(pdfDir, { recursive: true });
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
  rmSync(fixtureRoot, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("handlePdfDownload", () => {
  it.each(["during delivery", "before stream connection"])(
    "closes the real file descriptor when the response closes %s",
    async (timing) => {
      const bytes = Buffer.alloc(1024 * 1024, "p");
      writeArtifact(1, bytes);
      const res = new MockResponse();
      if (timing === "before stream connection") res.destroy();
      else {
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        res._write = (chunk, _encoding, callback) => {
          expect(chunk.length).toBeLessThan(bytes.length);
          res.destroy();
          callback();
        };
      }

      await handlePdfDownload(
        makeReq({ cookie: "valid" }),
        asResponse(res),
        makeDeps({ prisma: makePrisma({ job: completedJob() }) }),
      );
      const { stream, fd } = ownedReadable();
      if (!stream.closed) await once(stream, "close");

      expect(stream.destroyed).toBe(true);
      expect(stream.readableEnded).toBe(false);
      expect(() => fstatSync(fd)).toThrow(expect.objectContaining({ code: "EBADF" }));
      expect(res.listenerCount("close")).toBe(0);
    },
  );

  it("streams the PDF for an authenticated, in-scope caller (200)", async () => {
    writeArtifact(1, "PDF-BYTES");
    const res = new MockResponse();
    const finished = new Promise<void>((r) =>
      res.on("finish", () => {
        r();
      }),
    );

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        verifySessionToken: () => viewerSession,
        prisma: makePrisma({
          job: completedJob(viewerSession.userId),
          reportAuthorized: true,
          viewerGroups: ["group-1"],
        }),
      }),
    );
    await finished;

    expect(res.statusCode).toBe(200);
    expect(res.headers["Content-Type"]).toBe("application/pdf");
    expect(res.headers["Content-Disposition"]).toBe(
      "attachment; filename=\"Report, week 52, Dec 21-27 2026.pdf\"; filename*=UTF-8''%D0%9E%D1%82%D1%87%D1%91%D1%82%2C%20%D0%BD%D0%B5%D0%B4%D0%B5%D0%BB%D1%8F%2052%2C%2021%E2%80%9327%20%D0%B4%D0%B5%D0%BA%202026.pdf",
    );
    expect(res.headers["Cache-Control"]).toBe("private, no-store");
    expect(res.body).toBe("PDF-BYTES");
  });

  it("uses the job locale for the attachment filename", async () => {
    writeArtifact(1, "PDF-BYTES");
    const res = new MockResponse();
    const finished = new Promise<void>((r) =>
      res.on("finish", () => {
        r();
      }),
    );

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({
          job: completedJob(headSession.userId, 1, "en"),
          reportAuthorized: true,
          viewerGroups: ["group-1"],
        }),
      }),
    );
    await finished;

    expect(res.statusCode).toBe(200);
    expect(res.headers["Content-Disposition"]).toContain(
      'filename="Report, week 52, Dec 21-27 2026.pdf"',
    );
    expect(res.headers["Content-Disposition"]).toContain(
      "filename*=UTF-8''Report%2C%20week%2052%2C%20Dec%2021%E2%80%9327%202026.pdf",
    );
  });

  it("reads the session cookie under the deps cookie name (200)", async () => {
    writeArtifact(1, "PDF-BYTES");
    const res = new MockResponse();
    const finished = new Promise<void>((r) =>
      res.on("finish", () => {
        r();
      }),
    );

    await handlePdfDownload(
      makeReq({ cookie: "valid", cookieName: "test_pdf_session" }),
      asResponse(res),
      makeDeps({
        sessionCookieName: "test_pdf_session",
        verifySessionToken: () => viewerSession,
        prisma: makePrisma({
          job: completedJob(viewerSession.userId),
          reportAuthorized: true,
          viewerGroups: ["group-1"],
        }),
      }),
    );
    await finished;

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("PDF-BYTES");
  });

  it("rejects an unauthenticated request (401, no bytes)", async () => {
    const res = new MockResponse();

    await handlePdfDownload(makeReq({}), asResponse(res), makeDeps());

    expect(res.statusCode).toBe(401);
    expect(res.body).toBe("");
  });

  it("rejects a non-string session cookie value (validated, not cast)", async () => {
    const res = new MockResponse();
    const req = {
      cookies: { [AUTH_COOKIE_NAME]: 123_456 },
      params: { file: `${JOB_ID}.pdf` },
    } as unknown as Request;

    await handlePdfDownload(req, asResponse(res), makeDeps());

    expect(res.statusCode).toBe(401);
  });

  it("rejects an absent cookies container (401)", async () => {
    const res = new MockResponse();
    const req = { params: { file: `${JOB_ID}.pdf` } } as unknown as Request;

    await handlePdfDownload(req, asResponse(res), makeDeps());

    expect(res.statusCode).toBe(401);
  });

  it("rejects an out-of-scope caller, requester identity notwithstanding (403)", async () => {
    writeArtifact(1, "PDF-BYTES");
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        verifySessionToken: () => viewerSession,
        prisma: makePrisma({
          job: completedJob(),
          reportAuthorized: false,
          viewerGroups: [],
        }),
      }),
    );

    expect(res.statusCode).toBe(403);
    expect(res.body).toBe("");
  });

  it("rejects a revoked session (401)", async () => {
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        sessionRevocation: { isRevoked: () => Promise.resolve(true) },
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
      }),
    );

    expect(res.statusCode).toBe(401);
  });

  it("rejects a deactivated account (401)", async () => {
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({
          job: completedJob(),
          reportAuthorized: true,
          isActive: false,
        }),
      }),
    );

    expect(res.statusCode).toBe(401);
  });

  it("returns 404 when the job row is missing", async () => {
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({ prisma: makePrisma({ job: null, reportAuthorized: true }) }),
    );

    expect(res.statusCode).toBe(404);
  });

  it("returns 404 when the job is completed but the file is missing on disk", async () => {
    const res = new MockResponse();
    const logWarn = vi.fn();
    const logError = vi.fn();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
        logger: { ...createNullLogger(), warn: logWarn, error: logError },
      }),
    );

    expect(res.statusCode).toBe(404);
    // A missing file stays silent: only the symlink refusal is logged.
    expect(logWarn).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
  });

  describe.each(["EACCES", "ENOTDIR"] as const)("native %s artifact open failure", (code) => {
    // Root can bypass chmod permission bits; ENOTDIR stays native coverage at any UID.
    it.skipIf(
      code === "EACCES" && (typeof process.getuid !== "function" || process.getuid() === 0),
    )("returns 500 after a readable control (EACCES requires a non-root POSIX user)", async () => {
      writeArtifact(1, "PDF-BYTES");
      const filePath = join(pdfDir, artifactName(1));
      const owner = {
        ...headSession,
        userId: "a0000000-0000-4000-8000-000000000001",
        reportingGroupId: "b0000000-0000-4000-8000-000000000001",
      };
      const authController = createAuthController(process.env);
      const token = authController.issueSessionCookie(owner).token;
      const prisma = Object.assign(makePrisma({ job: completedJob(owner.userId) }), {
        user: {
          findUnique: () =>
            Promise.resolve({
              isActive: true,
              role: "head",
              reportingGroupId: owner.reportingGroupId,
              reportingGroup: { name: "Group 1" },
              viewerGroupAccess: [],
            }),
        },
      }) as unknown as PrismaService;
      const logError = vi.fn();
      const deps = makeDeps({
        prisma,
        verifySessionToken: (value) => authController.verifySessionToken(value),
        logger: { ...createNullLogger(), error: logError },
      });
      const readable = new MockResponse();
      const finished = once(readable, "finish");
      await handlePdfDownload(makeReq({ cookie: token }), asResponse(readable), deps);
      await finished;
      expect(readable.statusCode).toBe(200);
      expect(readable.body).toBe("PDF-BYTES");

      const failingDirectory = code === "EACCES" ? pdfDir : join(fixtureRoot, "not-a-directory");
      if (code === "EACCES") chmodSync(filePath, 0o000);
      else writeFileSync(failingDirectory, "regular file");
      try {
        expect(() =>
          realFs.openSync(join(failingDirectory, artifactName(1)), realFs.constants.O_RDONLY),
        ).toThrow(expect.objectContaining({ code }));
        const unreadable = new MockResponse();
        await handlePdfDownload(makeReq({ cookie: token }), asResponse(unreadable), {
          ...deps,
          pdfDir: failingDirectory,
        });
        expect(unreadable.body).toBe("");
        expect(unreadable.statusCode).toBe(500);
        expect(logError).toHaveBeenCalledExactlyOnceWith("pdf artifact open failed", {
          jobId: JOB_ID,
          code,
        });
      } finally {
        if (code === "EACCES") chmodSync(filePath, 0o600);
      }
    });
  });

  it("refuses to serve an artifact that is a symlink planted in the artifacts dir (404)", async () => {
    // A symlink at the generation-scoped artifact path must be rejected at
    // open (O_NOFOLLOW), never followed outside the pdfDir root.
    const outside = join(fixtureRoot, "outside.txt");
    writeFileSync(outside, "SECRET-OUTSIDE-BYTES");
    symlinkSync(outside, join(pdfDir, artifactName(1)));
    const res = new MockResponse();
    const logWarn = vi.fn();
    const logError = vi.fn();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
        logger: { ...createNullLogger(), warn: logWarn, error: logError },
      }),
    );

    expect(res.statusCode).toBe(404);
    expect(res.body).toBe("");
    expect(logWarn).toHaveBeenCalledExactlyOnceWith("pdf artifact symlink refused", {
      jobId: JOB_ID,
      code: "ELOOP",
    });
    expect(logError).not.toHaveBeenCalled();
    expect(JSON.stringify(logWarn.mock.calls)).not.toContain(fixtureRoot);
  });

  it("returns 404 for a non-completed job even with a same-named file on disk", async () => {
    writeArtifact(1, "PDF-BYTES");
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({
          job: {
            status: "pending",
            filePath: `/pdfs/${JOB_ID}.pdf`,
            reportId: REPORT_ID,
          },
          reportAuthorized: true,
        }),
      }),
    );

    expect(res.statusCode).toBe(404);
    expect(res.body).toBe("");
  });

  it("returns 404 when the persisted artifact path mismatches the requested path", async () => {
    writeArtifact(1, "PDF-BYTES");
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({
          job: {
            status: "completed",
            filePath: "/pdfs/other.pdf",
            reportId: REPORT_ID,
          },
          reportAuthorized: true,
        }),
      }),
    );

    expect(res.statusCode).toBe(404);
    expect(res.body).toBe("");
  });

  it("serves only the completed row's generation file when older generations remain on disk", async () => {
    // Generations 1 and 2 both exist; the row completed at generation 2, so
    // only the g2 bytes may be selected — never the g1 file.
    writeArtifact(1, "STALE-G1-BYTES");
    writeArtifact(2, "CURRENT-G2-BYTES");
    const res = new MockResponse();
    const finished = new Promise<void>((r) =>
      res.on("finish", () => {
        r();
      }),
    );

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({
          job: completedJob(headSession.userId, 2),
          reportAuthorized: true,
        }),
      }),
    );
    await finished;

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("CURRENT-G2-BYTES");
  });

  it("returns 404 when only an older generation's file exists on disk", async () => {
    writeArtifact(1, "STALE-G1-BYTES");
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({
          job: completedJob(headSession.userId, 2),
          reportAuthorized: true,
        }),
      }),
    );

    expect(res.statusCode).toBe(404);
    expect(res.body).toBe("");
  });

  it("never falls back to the legacy un-suffixed artifact name", async () => {
    // A pre-protocol `${jobId}.pdf` file must not be served even for a
    // generation-1 row — generation resolution is mandatory.
    writeFileSync(join(pdfDir, `${JOB_ID}.pdf`), "LEGACY-BYTES");
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid" }),
      asResponse(res),
      makeDeps({
        prisma: makePrisma({
          job: completedJob(headSession.userId, 1),
          reportAuthorized: true,
        }),
      }),
    );

    expect(res.statusCode).toBe(404);
    expect(res.body).toBe("");
  });

  it("returns 404 for a non-UUID jobId path param", async () => {
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: "valid", file: "not-a-uuid.pdf" }),
      asResponse(res),
      makeDeps({ prisma: makePrisma({ reportAuthorized: true }) }),
    );

    expect(res.statusCode).toBe(404);
  });

  it("rejects a PDF-export worker token in the session cookie (401)", async () => {
    const authController = createAuthController(process.env);
    const workerToken = jwt.sign({ reportId: REPORT_ID, kind: "pdf-export" }, PDF_SECRET, {
      expiresIn: "5m",
    });
    const res = new MockResponse();

    await handlePdfDownload(
      makeReq({ cookie: workerToken }),
      asResponse(res),
      makeDeps({
        verifySessionToken: (token) => authController.verifySessionToken(token),
        prisma: makePrisma({ job: completedJob(), reportAuthorized: true }),
      }),
    );

    expect(res.statusCode).toBe(401);
    expect(res.body).toBe("");
  });
});

import { type ReadStream } from "node:fs";
import { Writable } from "node:stream";

import { AUTH_COOKIE_NAME, type UserSession } from "@weeklyreport/shared";
import type { Request, Response } from "express";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service";

export const JOB_ID = "11111111-1111-4111-8111-111111111111";

export const REPORT_ID = "22222222-2222-4222-8222-222222222222";

export const SESSION_SECRET = "pdf-download-handler-session-secret-32ch";

export const PDF_SECRET = "pdf-download-handler-pdf-secret-32-chars";

export const headSession: UserSession = {
  userId: "a0000000-0000-4000-8000-0000000000h1",
  email: "head@test.local",
  name: "Head One",
  role: "head",
  activeReportId: null,
  activeReportSectionId: null,
  reportingGroupId: "group-1",
  reportingGroupName: "Group 1",
};

export const viewerSession: UserSession = {
  userId: "a0000000-0000-4000-8000-0000000000v1",
  email: "viewer@test.local",
  name: "Viewer One",
  role: "viewer",
  activeReportId: null,
  activeReportSectionId: null,
};

const HTTP_OK = 200;

// Express Response stand-in: a Writable that records status, headers, body.
export class MockResponse extends Writable {
  statusCode = HTTP_OK;
  headersSent = false;
  readonly headers: Record<string, string> = {};
  private readonly chunks: Buffer[] = [];

  status(code: number): this {
    this.statusCode = code;
    return this;
  }

  setHeader(name: string, value: string): void {
    this.headers[name] = value;
  }

  // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
  override _write(chunk: Buffer, _enc: BufferEncoding, cb: (error?: Error | null) => void): void {
    this.chunks.push(Buffer.from(chunk));
    cb();
  }

  get body(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }
}

export function asResponse(res: MockResponse): Response {
  return res as unknown as Response;
}

export function makeReq(opts: { cookie?: string; cookieName?: string; file?: string }): Request {
  return {
    cookies: opts.cookie ? { [opts.cookieName ?? AUTH_COOKIE_NAME]: opts.cookie } : {},
    params: { file: opts.file ?? `${JOB_ID}.pdf` },
  } as unknown as Request;
}

export interface PrismaStubOptions {
  job?: {
    status: string;
    filePath: string;
    reportId: string;
    generation?: number;
    requestedBy?: string;
    locale?: string;
    report?: { readonly periodStart: Date; readonly periodEnd: Date };
  } | null;
  reportAuthorized?: boolean;
  isActive?: boolean;
  viewerGroups?: string[];
}

export function makePrisma(opts: PrismaStubOptions = {}): PrismaService {
  const stub = {
    user: {
      findUnique: () => Promise.resolve({ isActive: opts.isActive ?? true }),
    },
    viewerGroupAccess: {
      findMany: () => Promise.resolve((opts.viewerGroups ?? []).map((groupId) => ({ groupId }))),
    },
    reportSection: { findFirst: () => Promise.resolve(null) },
    reportingGroup: { findUnique: () => Promise.resolve(null) },
    organization: {
      findUnique: () => Promise.resolve({ shortName: "Demo", fullName: "Product Team" }),
      upsert: () => Promise.resolve({ shortName: "Demo", fullName: "Product Team" }),
    },
    appSettings: {
      findUnique: () => Promise.resolve({ defaultTimezone: "Europe/Moscow" }),
    },
    pdfExportJob: {
      findUnique: () => Promise.resolve(opts.job ?? null),
    },
    report: {
      findFirst: () => Promise.resolve((opts.reportAuthorized ?? false) ? { id: REPORT_ID } : null),
      findUnique: () =>
        Promise.resolve((opts.reportAuthorized ?? false) ? { id: REPORT_ID } : null),
    },
  };
  return stub as unknown as PrismaService;
}

const COMPLETED_PERIOD_START = new Date("2026-12-21T00:00:00.000Z");
const COMPLETED_PERIOD_END = new Date("2026-12-27T23:59:59.000Z");

export function completedJob(
  requestedBy = headSession.userId,
  generation = 1,
  locale = "ru",
): {
  status: string;
  filePath: string;
  reportId: string;
  generation: number;
  requestedBy: string;
  locale: string;
  report: { readonly periodStart: Date; readonly periodEnd: Date };
} {
  return {
    status: "completed",
    filePath: `/pdfs/${JOB_ID}.pdf`,
    reportId: REPORT_ID,
    generation,
    requestedBy,
    locale,
    report: { periodStart: COMPLETED_PERIOD_START, periodEnd: COMPLETED_PERIOD_END },
  };
}

// The durable row keeps the canonical public URL; the physical artifact is
// generation-scoped — `${jobId}-g${generation}.pdf`.
export function artifactName(generation: number): string {
  return `${JOB_ID}-g${generation}.pdf`;
}

export const ownedStreams: ReadStream[] = [];

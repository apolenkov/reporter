import type { INestApplication } from "@nestjs/common";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { AUTH_COOKIE_NAME, type DbRole } from "@weeklyreport/shared";
import type { Request, Response } from "express";

import type { createNullLogger } from "../../../lib/logger/logger";
import { createContextFactory as createContextFactoryImpl } from "../trpc/trpc.context";
import type { TrpcContext } from "../trpc/trpc.context.js";

const testContextEnv = () => ({
  NODE_ENV: (process.env.NODE_ENV ?? "test") as "development" | "production" | "test",
  AUTH_DEV_MODE: process.env.AUTH_DEV_MODE === "true",
  AUTH_DEV_MODE_ALLOW_TEST: process.env.AUTH_DEV_MODE_ALLOW_TEST as "true" | "false" | undefined,
  AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET ?? "integration-test-secret-32-chars-or-more",
  PDF_EXPORT_JWT_SECRET: process.env.PDF_EXPORT_JWT_SECRET ?? "pdf-export-secret-32-chars-or-more",
});

export function createContextFactory(
  app: INestApplication,
  logger: ReturnType<typeof createNullLogger>,
): ({ req }: CreateExpressContextOptions) => Promise<TrpcContext> {
  return createContextFactoryImpl(app, logger, testContextEnv());
}

export interface MockNestApp {
  get: (token: unknown) => unknown;
}

export function makeReq(cookieToken?: string): CreateExpressContextOptions {
  const req = {
    cookies: cookieToken ? { [AUTH_COOKIE_NAME]: cookieToken } : {},
  } as unknown as Request;
  const res = {} as unknown as Response;
  return {
    req,
    res,
    info: {
      accept: null,
      type: "query",
      isBatchCall: false,
      calls: [],
      connectionParams: null,
      signal: new AbortController().signal,
      url: null,
    },
  };
}

export const TEST_REPORT_ID = "11111111-2222-4333-8444-555555555555";

export const PDF_SECRET = "pdf-export-secret-32-chars-or-more";

export const PDF_JOB_ID = "a0000000-0000-4000-8000-000000000099";

export const SESSION_SECRET = "integration-test-secret-32-chars-or-more";

// PDF token with requestedBy rebuilds the requester's real session so the
// worker renders scoped to their in-app view (not an empty viewer slice).
export const HEAD_REQUESTER_ID = "a1111111-2222-4333-8444-555555555555";

export const VIEWER_REQUESTER_ID = "a2222222-3333-4444-8555-666666666666";

export const GRANTED_GROUP_ID = "a3333333-4444-4555-8666-777777777777";

export interface RequesterUser {
  id: string;
  email: string;
  name: string;
  role: DbRole;
  reportingGroupId: string | null;
}

import { once } from "node:events";
import type { AddressInfo } from "node:net";

import type { Strategy as SamlStrategy } from "@node-saml/passport-saml";
import type { PrismaClient } from "@prisma/client";
import express, { type Request, type RequestHandler, type Response } from "express";
import passport from "passport";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  loginAttemptsTotal,
  metricsRegistry,
} from "../../infrastructure/metrics/metrics.registry.js";
import { type AuditLogger, createNullAuditLogger } from "../../test-utils/audit-logger.js";
import {
  createSamlAuthenticationCallback,
  createSamlCallbackHandler,
  mountAuthRoutes,
} from "./auth.routes";
import {
  ReportingGroupRequiredError,
  SamlIdentityMismatchError,
  type SamlProfile,
} from "./saml/user-session.js";

const FRONTEND_URL = "https://app.example.com";
const PROFILE: SamlProfile = {
  samlId: "saml-user",
  email: "user@example.com",
  displayName: "SAML User",
  role: "viewer",
};

function makeReq(): Request {
  return { ip: "127.0.0.1" } as unknown as Request;
}

function makeRes() {
  const res = { redirect: vi.fn(), setHeader: vi.fn() };
  return res as unknown as Response & typeof res;
}

function makeDeps(frontendUrl = FRONTEND_URL) {
  const loginFail = vi.fn();
  return {
    deps: {
      auditLogger: { ...createNullAuditLogger(), loginFail },
      frontendUrl,
    },
    loginFail,
  };
}

describe("SAML authentication callback", () => {
  beforeEach(() => {
    metricsRegistry.resetMetrics();
  });

  it.each([FRONTEND_URL, `${FRONTEND_URL}/`])(
    "audits, meters, and redirects a rejected assertion (frontendUrl %s)",
    async (frontendUrl) => {
      const req = makeReq();
      const res = makeRes();
      const next = vi.fn();
      const { deps, loginFail } = makeDeps(frontendUrl);

      createSamlAuthenticationCallback(deps, { req, res, next })(null, false);

      expect(loginFail).toHaveBeenCalledTimes(1);
      expect(loginFail).toHaveBeenCalledWith({
        userId: "anonymous",
        role: null,
        ip: "127.0.0.1",
        reason: "invalid_assertion",
      });
      expect(await metricsRegistry.metrics()).toContain(
        'cr_login_attempts_total{method="saml",outcome="fail"} 1',
      );
      expect(res.redirect).toHaveBeenCalledTimes(1);
      const location = res.redirect.mock.calls[0]?.[0] as string;
      const target = new URL(location);
      expect(target.origin).toBe(FRONTEND_URL);
      expect(target.pathname).toBe("/auth/error");
      expect(target.searchParams.get("reason")).toBe("invalid_assertion");
      expect(location).toBe(`${FRONTEND_URL}/auth/error?reason=invalid_assertion`);
      expect(next).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["no profile", null, false],
    ["an error", new Error("invalid signature"), PROFILE],
  ])("ignores the details Passport adds to a refusal with %s", (_name, error, user) => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();
    const { deps, loginFail } = makeDeps();
    const callback = createSamlAuthenticationCallback(deps, { req, res, next });

    const answer: Parameters<passport.AuthenticateCallback> = [
      error,
      user,
      { message: "detail from the provider" },
    ];
    callback(...answer);

    expect(loginFail).toHaveBeenCalledTimes(1);
    expect(loginFail).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "invalid_assertion" }),
    );
    expect(res.redirect.mock.calls).toEqual([
      [`${FRONTEND_URL}/auth/error?reason=invalid_assertion`],
    ]);
    expect(next).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
  });

  it("audits and meters a production-parser signature rejection before provisioning", async () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();
    const { deps, loginFail } = makeDeps();

    createSamlAuthenticationCallback(deps, { req, res, next })(
      new Error("invalid signature"),
      PROFILE,
    );

    expect(loginFail).toHaveBeenCalledWith({
      userId: "anonymous",
      role: null,
      ip: "127.0.0.1",
      reason: "invalid_assertion",
    });
    expect(await loginAttemptsTotal.get()).toMatchObject({
      values: [{ labels: { method: "saml", outcome: "fail" }, value: 1 }],
    });
    expect(res.redirect).toHaveBeenCalledWith(
      `${FRONTEND_URL}/auth/error?reason=invalid_assertion`,
    );
    expect(next).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
  });

  it("hands an accepted profile to the existing success path", async () => {
    const req = makeReq();
    const res = makeRes();
    const next = vi.fn();
    const { deps, loginFail } = makeDeps();

    createSamlAuthenticationCallback(deps, { req, res, next })(null, PROFILE);

    expect(req.user).toBe(PROFILE);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
    expect(loginFail).not.toHaveBeenCalled();
    expect(await metricsRegistry.metrics()).not.toContain(
      'cr_login_attempts_total{method="saml",outcome="fail"}',
    );
    expect(res.redirect).not.toHaveBeenCalled();
  });
});

describe("SAML post-passport callback — audit error hygiene", () => {
  const INTERNAL_MARKER = "SECRET_INTERNAL_DB_DETAIL";

  type LoginFailMock = ReturnType<typeof vi.fn<AuditLogger["loginFail"]>>;

  function makeCallbackDeps(loginFail: LoginFailMock, failure: Error = new Error(INTERNAL_MARKER)) {
    const authController = {
      issueSessionCookie: vi.fn(),
      verifySessionToken: vi.fn(),
    };
    const prisma = {
      $queryRaw: vi.fn(() => Promise.reject(failure)),
    } as unknown as PrismaClient;
    const provisionLeadWorkspace = vi.fn();
    const auditLogger = {
      ...createNullAuditLogger(),
      loginSuccess: vi.fn(),
      loginFail,
    };
    const reportSignInFailure = vi.fn();
    return {
      deps: {
        prisma,
        authController,
        auditLogger,
        provisionLeadWorkspace,
        reportSignInFailure,
        frontendUrl: FRONTEND_URL,
        env: {},
      } as unknown as Parameters<typeof createSamlCallbackHandler>[0],
      loginFail,
      reportSignInFailure,
    };
  }

  beforeEach(() => {
    metricsRegistry.resetMetrics();
  });

  it("records a fixed reason in the audit record, never the internal error detail", async () => {
    const req = makeReq();
    req.user = PROFILE;
    const res = makeRes();
    const { deps, loginFail, reportSignInFailure } = makeCallbackDeps(
      vi.fn<AuditLogger["loginFail"]>(),
    );

    await createSamlCallbackHandler(deps)(req, res);

    expect(loginFail).toHaveBeenCalledTimes(1);
    expect(loginFail).toHaveBeenCalledWith({
      userId: "anonymous",
      role: null,
      ip: "127.0.0.1",
      reason: "callback-error",
    });
    const recordedReason = loginFail.mock.calls[0]?.[0]?.reason;
    expect(recordedReason).not.toContain(INTERNAL_MARKER);
    expect(reportSignInFailure).toHaveBeenCalledWith(
      expect.objectContaining({ message: INTERNAL_MARKER }),
    );
  });

  it.each([
    [new Error(INTERNAL_MARKER), "sign_in_failed"],
    [new ReportingGroupRequiredError(INTERNAL_MARKER), "account_not_ready"],
    [new SamlIdentityMismatchError(INTERNAL_MARKER), "account_not_ready"],
  ])("opens the sign-in error page without the internal cause of %o", async (failure, reason) => {
    const req = makeReq();
    req.user = PROFILE;
    const res = makeRes();
    const { deps, loginFail, reportSignInFailure } = makeCallbackDeps(
      vi.fn<AuditLogger["loginFail"]>(),
      failure,
    );

    await createSamlCallbackHandler(deps)(req, res);

    expect(res.redirect.mock.calls).toEqual([[`${FRONTEND_URL}/auth/error?reason=${reason}`]]);
    expect(res.setHeader).not.toHaveBeenCalled();
    expect(deps.authController.issueSessionCookie).not.toHaveBeenCalled();
    expect(loginFail).toHaveBeenCalledTimes(1);
    expect(reportSignInFailure).toHaveBeenCalledTimes(1);
  });

  it("never passes a failed sign-in on to the next handler", async () => {
    const req = makeReq();
    req.user = PROFILE;
    const res = makeRes();
    const next = vi.fn();
    const { deps } = makeCallbackDeps(vi.fn<AuditLogger["loginFail"]>());

    // Express passes `next` although the handler does not declare it.
    const handler: RequestHandler = createSamlCallbackHandler(deps);
    const call: Parameters<RequestHandler> = [req, res, next];
    await handler(...call);

    expect(res.redirect).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
  });

  it("opens the error page even when reporting the failure throws", async () => {
    const req = makeReq();
    req.user = PROFILE;
    const res = makeRes();
    const { deps, reportSignInFailure } = makeCallbackDeps(vi.fn<AuditLogger["loginFail"]>());
    reportSignInFailure.mockImplementation(() => {
      throw new Error("the error tracker is down");
    });

    await createSamlCallbackHandler(deps)(req, res);

    expect(res.redirect.mock.calls).toEqual([[`${FRONTEND_URL}/auth/error?reason=sign_in_failed`]]);
  });

  it("meters the failure as a failed SAML login", async () => {
    const req = makeReq();
    req.user = PROFILE;
    const res = makeRes();
    const { deps } = makeCallbackDeps(vi.fn<AuditLogger["loginFail"]>());

    await createSamlCallbackHandler(deps)(req, res);

    expect(await metricsRegistry.metrics()).toContain(
      'cr_login_attempts_total{method="saml",outcome="fail"} 1',
    );
  });
});

describe("SAML sign-in failure before the route handlers", () => {
  afterEach(() => passport.unuse("saml"));

  it.each([
    {
      failure: "the strategy cannot build the request",
      method: "GET",
      path: "/auth/saml/login",
      body: null,
    },
    {
      failure: "the answer is over the size limit",
      method: "POST",
      path: "/auth/saml/callback",
      body: "x".repeat(200_000),
    },
  ])("opens the sign-in error page when $failure", async ({ method, path, body }) => {
    const app = express();
    const { deps, loginFail } = makeDeps();
    const strategy = {
      name: "saml",
      authenticate(this: { error(failure: Error): void }) {
        this.error(new Error("strategy failed"));
      },
    } as unknown as SamlStrategy;
    mountAuthRoutes(app, strategy, {
      ...deps,
      reportSignInFailure: vi.fn(),
      env: { AUTH_DEV_MODE: "false", FRONTEND_URL },
    } as unknown as Parameters<typeof mountAuthRoutes>[2]);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");

    const { port } = server.address() as AddressInfo;
    const headers = { "content-type": "application/x-www-form-urlencoded" };
    const url = `http://127.0.0.1:${port}${path}`;
    const response = await fetch(url, { method, body, headers, redirect: "manual" });
    server.close();

    expect(response.headers.get("location")).toBe(
      `${FRONTEND_URL}/auth/error?reason=sign_in_failed`,
    );
    expect(loginFail).toHaveBeenCalledTimes(1);
  });
});

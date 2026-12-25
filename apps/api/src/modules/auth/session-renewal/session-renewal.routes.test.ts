import { AUTH_COOKIE_NAME, omitProperties } from "@weeklyreport/shared";
import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import { signPdfExportToken } from "../../pdf-export/pdf-export-2/pdf-export.token.js";
import {
  type AuthServer,
  FRONTEND_URL,
  leadSession,
  LIVE_GROUP_ID,
  LIVE_SECTION_ID,
  nowInSeconds,
  olderToken,
  REPORT_ID,
  SID,
  startAuthServer,
  tokenOfAge,
} from "./session-renewal.fixtures.js";
import { SESSION_TTL_SECONDS, SIGN_IN_TTL_SECONDS } from "./session-token.js";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const servers = new Set<AuthServer>();

async function start(...args: Parameters<typeof startAuthServer>): Promise<AuthServer> {
  const server = await startAuthServer(...args);
  servers.add(server);
  return server;
}

function renewedToken(response: Response): string {
  const cookie = expectDefined(response.headers.get("set-cookie"));
  return expectDefined(new RegExp(`^${AUTH_COOKIE_NAME}=([^;]+)`).exec(cookie)?.[1]);
}

const claimsOf = (response: Response) => jwt.decode(renewedToken(response)) as jwt.JwtPayload;

function expectRefusal(response: Response, status: number): void {
  expect(response.status).toBe(status);
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(response.headers.get("cache-control")).toBe("no-store");
}

afterEach(async () => {
  await Promise.all([...servers].map((server) => server.close()));
  servers.clear();
});

describe("renewing a session", () => {
  it("sets a token for an hour or until the sign-in ends and keeps the sign-in", async () => {
    const server = await start();
    const token = tokenOfAge(SIGN_IN_TTL_SECONDS / 4);
    const before = jwt.decode(token) as jwt.JwtPayload;
    const signInEnd = (before.auth_time as number) + SIGN_IN_TTL_SECONDS;

    const response = await server.renew(token);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    const claims = claimsOf(response);
    const issuedAt = expectDefined(claims.iat);
    const expiresAt = Math.min(issuedAt + SESSION_TTL_SECONDS, signInEnd);
    expect(claims).toMatchObject({ auth_time: before.auth_time as number, sid: SID });
    expect(claims.exp).toBe(expiresAt);
    expect(response.headers.get("set-cookie")).toContain(`Max-Age=${expiresAt - issuedAt};`);
    expect(await response.json()).toEqual({
      sessionEndsAt: expiresAt * 1000,
      signInEndsAt: signInEnd * 1000,
    });
  });

  // The one test that names the hour: it must fail when somebody changes the length of access.
  it("does not move the end of a sign-in, one hour after it, fifty minutes in", async () => {
    const server = await start();
    const token = tokenOfAge(50 * MINUTE);
    const { auth_time: signedInAt } = jwt.decode(token) as { auth_time: number };
    const end = (signedInAt + HOUR) * 1000;

    const first = await server.renew(token);
    const second = await server.renew(renewedToken(first));

    for (const response of [first, second]) {
      const { exp, iat } = claimsOf(response);
      const lifetime = expectDefined(exp) - expectDefined(iat);
      // A few seconds may pass between signing the test token and the answer.
      expect(lifetime).toBeGreaterThanOrEqual(10 * MINUTE - 3);
      expect(lifetime).toBeLessThanOrEqual(10 * MINUTE);
      expect(response.headers.get("set-cookie")).toContain(`Max-Age=${lifetime};`);
      expect(await response.json()).toEqual({ sessionEndsAt: end, signInEndsAt: end });
    }
  });

  it("cuts the last token and its cookie at the end of the sign-in", async () => {
    const server = await start();

    const response = await server.renew(tokenOfAge(SIGN_IN_TTL_SECONDS - HOUR / 2));

    const claims = claimsOf(response);
    const lifetime = expectDefined(claims.exp) - expectDefined(claims.iat);
    // A second may pass between signing the test token and the answer.
    expect(lifetime).toBeGreaterThanOrEqual(HOUR / 2 - 2);
    expect(lifetime).toBeLessThanOrEqual(HOUR / 2);
    expect(response.headers.get("set-cookie")).toContain(`Max-Age=${lifetime};`);
    const ends = (await response.json()) as { sessionEndsAt: number; signInEndsAt: number };
    expect(ends.sessionEndsAt).toBe(ends.signInEndsAt);
  });

  it("takes the role, the group and the section from the database", async () => {
    const server = await start();
    const token = tokenOfAge(60, {
      role: "viewer",
      viewerGroupAccess: ["77777777-7777-4777-8777-777777777777"],
      organization: { shortName: "OLD", fullName: "Old organization" },
      reportingGroupName: "Old group",
    });

    const renewed = claimsOf(await server.renew(token));
    const claims = omitProperties(renewed, ["iat", "exp", "auth_time"]);

    expect(claims).toEqual({
      userId: leadSession.userId,
      email: leadSession.email,
      name: leadSession.name,
      role: "lead",
      reportingGroupId: LIVE_GROUP_ID,
      activeReportId: REPORT_ID,
      activeReportSectionId: LIVE_SECTION_ID,
      sid: SID,
    });
  });

  it("drops a section and a group the person no longer has", async () => {
    const server = await start({
      role: "viewer",
      reportingGroupId: null,
      reportingGroup: null,
      authoredReportSections: [],
      viewerGroupAccess: [{ groupId: LIVE_GROUP_ID }],
    });

    const claims = claimsOf(await server.renew(tokenOfAge(60)));

    expect(claims.role).toBe("viewer");
    expect(claims).not.toHaveProperty("activeReportSectionId");
    expect(claims).not.toHaveProperty("reportingGroupId");
    expect(claims).not.toHaveProperty("viewerGroupAccess");
  });

  it("writes the person, the role and the address to the audit log and nothing else", async () => {
    const server = await start();

    await server.renew(tokenOfAge(60));

    expect(server.logger.info).toHaveBeenCalledExactlyOnceWith("audit", {
      event: "session-renewed",
      userId: leadSession.userId,
      role: "lead",
      ip: "127.0.0.1",
    });
  });

  it("renews a token without the new claims once and gives it an identifier", async () => {
    const server = await start();
    const token = olderToken();
    const { iat } = jwt.decode(token) as jwt.JwtPayload;

    const first = await server.renew(token);
    const claims = claimsOf(first);

    expect(first.status).toBe(200);
    expect(claims.auth_time).toBe(iat);
    expect(claims.sid).toMatch(/^[0-9a-f-]{36}$/);
    expectRefusal(await server.renew(token), 401);
    expect((await server.renew(renewedToken(first))).status).toBe(200);
  });
});

describe("refusing a page that is not ours", () => {
  it.each([
    ["a foreign Origin", { origin: "https://evil.example.net", "x-session-renew": "1" }],
    [
      "a foreign Origin that claims to be the same site",
      {
        origin: "https://evil.example.net",
        "sec-fetch-site": "same-origin",
        "x-session-renew": "1",
      },
    ],
    ["no Origin and no browser mark", { "x-session-renew": "1" }],
    ["no Origin and a neighbour site", { "sec-fetch-site": "same-site", "x-session-renew": "1" }],
    ["our Origin without the renewal header", { origin: FRONTEND_URL }],
    ["another value of the renewal header", { origin: FRONTEND_URL, "x-session-renew": "0" }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("answers 403 to %s", async (_name, headers) => {
    const server = await start();

    expectRefusal(await server.renewWith(tokenOfAge(60), headers), 403);
  });

  it("accepts the browser's own mark when a proxy has cut the Origin", async () => {
    const server = await start();

    const response = await server.renew(tokenOfAge(60), { "sec-fetch-site": "same-origin" });

    expect(response.status).toBe(200);
  });
});

describe("refusing a token", () => {
  it("answers 401 without a cookie, also when development sign-in is on", async () => {
    const server = await start();

    expectRefusal(await server.renew(), 401);
  });

  it.each([
    ["garbage", () => "not-a-token"],
    ["an expired token", () => tokenOfAge(60, { exp: nowInSeconds() - 1 })],
    ["a token issued in the future", () => tokenOfAge(60, { iat: nowInSeconds() + 60 })],
    ["a sign-in later than the issue", () => tokenOfAge(-60)],
    ["a sign-in that has just ended", () => tokenOfAge(SIGN_IN_TTL_SECONDS)],
    [
      "a PDF export token",
      () =>
        signPdfExportToken(
          { reportId: REPORT_ID, jobId: SID, requestedBy: leadSession.userId },
          "pdf-export-test-secret-32-characters-min",
        ),
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("answers 401 to %s", async (_name, makeToken) => {
    const server = await start();

    expectRefusal(await server.renew(makeToken()), 401);
  });

  it.each([
    ["deactivated", { isActive: false }],
    ["removed", null],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("answers 401 to a %s person", async (_name, user) => {
    const server = await start(user);

    expectRefusal(await server.renew(tokenOfAge(60)), 401);
    server.redis.state.down = true;
    const withoutRedis = await server.renew(tokenOfAge(60));
    expectRefusal(withoutRedis, 401);
    expect(await withoutRedis.json()).toEqual({ error: "Unauthorized" });
  });

  it("answers 401 to a person whose sessions were just revoked", async () => {
    const server = await start();
    server.redis.state.revoked = true;

    expectRefusal(await server.renew(tokenOfAge(60)), 401);
  });

  it("answers 503 when Redis cannot say whether the sign-in has ended", async () => {
    const server = await start();
    server.redis.state.down = true;

    expectRefusal(await server.renew(tokenOfAge(60)), 503);
    expectRefusal(await server.renew(olderToken()), 503);
  });

  it("still tells when the present session ends if Redis is down", async () => {
    const server = await start();
    server.redis.state.down = true;
    const signedInAt = nowInSeconds() - 60;

    const response = await server.renew(tokenOfAge(60, { exp: signedInAt + HOUR }));

    expect(await response.json()).toEqual({
      sessionEndsAt: (signedInAt + HOUR) * 1000,
      signInEndsAt: (signedInAt + SIGN_IN_TTL_SECONDS) * 1000,
    });
  });
});

describe("signing out", () => {
  it.each([
    ["a token", () => tokenOfAge(SIGN_IN_TTL_SECONDS / 4), (SIGN_IN_TTL_SECONDS * 3) / 4],
    ["a token without the new claims", olderToken, SIGN_IN_TTL_SECONDS],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("ends the renewal of %s until the sign-in ends", async (_name, makeToken, left) => {
    const server = await start();
    const token = makeToken();

    const signOut = await server.signOut(token);

    expect(signOut.headers.get("set-cookie")).toContain("Max-Age=0");
    expectRefusal(await server.renew(token), 401);
    const [secondsKept] = [...server.redis.values.values()];
    expect(secondsKept).toBeGreaterThanOrEqual(left - 2);
    expect(secondsKept).toBeLessThanOrEqual(left);
  });

  it("does not end another sign-in of the same person", async () => {
    const server = await start();

    await server.signOut(tokenOfAge(60, { sid: "8f14e45f-ceea-467f-a8d5-0b2c1d3e4f5a" }));

    expect((await server.renew(tokenOfAge(60))).status).toBe(200);
  });

  it("still clears the cookie without Redis and logs no personal data", async () => {
    const server = await start();
    server.redis.state.down = true;
    const token = tokenOfAge(60);

    const signOut = await server.signOut(token);

    expect(signOut.status).toBe(302);
    expect(signOut.headers.get("set-cookie")).toMatch(
      new RegExp(`^${AUTH_COOKIE_NAME}=;.*Max-Age=0`),
    );
    expect(server.logger.warn).toHaveBeenCalledOnce();
    const logged = JSON.stringify(server.logger.warn.mock.calls);
    for (const secret of [token, SID, leadSession.email, leadSession.name]) {
      expect(logged).not.toContain(secret);
    }
  });
});

describe("the limit of renewals", () => {
  const LIMIT = 10;
  const OTHER_PERSON = "99999999-9999-4999-8999-999999999999";

  it("stops one person, not the office behind the same address, and never the sign-in", async () => {
    const server = await start();
    const token = tokenOfAge(60);
    for (let i = 0; i < LIMIT; i += 1) {
      expect((await server.renew(token)).status).toBe(200);
    }

    expectRefusal(await server.renew(token), 429);
    expect((await server.renew(tokenOfAge(60, { userId: OTHER_PERSON }))).status).toBe(200);
    expect((await server.openSignIn()).status).toBe(302);
  });

  it("counts requests without a valid token by address, apart from people", async () => {
    const server = await start();
    for (let i = 0; i < LIMIT; i += 1) expectRefusal(await server.renew("garbage"), 401);

    expectRefusal(await server.renew("garbage"), 429);
    expect((await server.renew(tokenOfAge(60))).status).toBe(200);
    expect((await server.openSignIn()).status).toBe(302);
  });
});

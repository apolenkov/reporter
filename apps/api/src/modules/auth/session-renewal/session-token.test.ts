import type { UserSession } from "@weeklyreport/shared";
import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createAuthController } from "../auth.controller.js";
import { continueSignIn, SESSION_TTL_SECONDS, SIGN_IN_TTL_SECONDS } from "./session-token.js";

const SECRET = "session-token-test-secret-32-characters";
const NOW = 1_800_000_000;
const HOUR = 3600;
const SID = "0b9f7f0e-6c1e-4b53-9a57-0f0a3c1d2e4f";

const session: UserSession = {
  userId: "11111111-1111-4111-8111-111111111111",
  email: "viewer@example.test",
  name: "Viewer",
  role: "viewer",
  activeReportId: null,
  activeReportSectionId: null,
};

const controller = createAuthController({ AUTH_JWT_SECRET: SECRET });

function sign(claims: Record<string, unknown>): string {
  return jwt.sign({ ...session, iat: NOW, exp: NOW + HOUR, ...claims }, SECRET, {
    algorithm: "HS256",
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW * 1000);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a session token", () => {
  it("names its sign-in from the first issue on", () => {
    const { token, setCookieHeader } = controller.issueSessionCookie(session);

    expect(jwt.decode(token)).toMatchObject({ auth_time: NOW, iat: NOW, exp: NOW + HOUR });
    expect(setCookieHeader).toContain("Max-Age=3600");
    expect(controller.readSignIn(token)).toEqual({
      authTime: NOW,
      sid: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      singleRenewal: false,
      tokenEndsAt: NOW + HOUR,
    });
  });

  it("gives each sign-in its own identifier", () => {
    const [first, second] = [session, session].map(
      (payload) => controller.readSignIn(controller.issueSessionCookie(payload).token)?.sid,
    );

    expect(first).not.toBe(second);
  });

  it("carries nothing that is read from the database on every request", () => {
    const { token } = controller.issueSessionCookie({
      ...session,
      organization: {
        shortName: "TEST",
        fullName: "Test organization",
        timeZone: "Europe/Moscow",
      },
      reportingGroupName: "Test group",
      viewerGroupAccess: ["22222222-2222-4222-8222-222222222222"],
    });

    expect(Object.keys(jwt.decode(token) as object).toSorted()).toEqual([
      "activeReportId",
      "activeReportSectionId",
      "auth_time",
      "email",
      "exp",
      "iat",
      "name",
      "role",
      "sid",
      "userId",
    ]);
  });

  it("still yields a plain session to other requests", () => {
    const verified = controller.verifySessionToken(sign({ auth_time: NOW, sid: SID }));

    expect(verified).toEqual(session);
  });
});

describe("reading the sign-in of a token", () => {
  it("counts the issue time of an older token as its sign-in, for one renewal", () => {
    const token = sign({});
    const signIn = expectDefined(controller.readSignIn(token));

    expect(signIn).toMatchObject({ authTime: NOW, singleRenewal: true });
    expect(signIn.sid).toMatch(/^[0-9a-f]{64}$/);
    expect(controller.readSignIn(token)?.sid).toBe(signIn.sid);
  });

  it("allows a small difference between server clocks", () => {
    expect(controller.readSignIn(sign({ iat: NOW + 5 }))).not.toBeNull();
    expect(controller.readSignIn(sign({ iat: NOW + 6 }))).toBeNull();
  });

  it.each([
    ["a sign-in later than the issue", { auth_time: NOW + 1, sid: SID }],
    ["a negative sign-in time", { auth_time: -1, sid: SID }],
    ["a zero sign-in time", { auth_time: 0, sid: SID }],
    ["a fractional sign-in time", { auth_time: NOW - 0.5, sid: SID }],
    ["a sign-in time given as text", { auth_time: String(NOW), sid: SID }],
    ["a sign-in time without an identifier", { auth_time: NOW }],
    ["an identifier without a sign-in time", { sid: SID }],
    ["an identifier of another shape", { auth_time: NOW, sid: "1" }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("refuses %s", (_name, claims) => {
    expect(controller.readSignIn(sign(claims))).toBeNull();
  });

  it("refuses a token that never expires", () => {
    const token = jwt.sign({ ...session, iat: NOW, auth_time: NOW, sid: SID }, SECRET);

    expect(controller.readSignIn(token)).toBeNull();
  });
});

describe("the end of a sign-in", () => {
  const signInAgedSeconds = (age: number) => ({
    authTime: NOW - age,
    sid: SID,
    singleRenewal: false,
    tokenEndsAt: NOW + HOUR,
  });

  it.each([
    [
      "a quarter of the sign-in in",
      SIGN_IN_TTL_SECONDS / 4,
      Math.min(SESSION_TTL_SECONDS, (SIGN_IN_TTL_SECONDS * 3) / 4),
    ],
    [
      "exactly one token before the end",
      SIGN_IN_TTL_SECONDS - SESSION_TTL_SECONDS,
      SESSION_TTL_SECONDS,
    ],
    ["half an hour before the end", SIGN_IN_TTL_SECONDS - HOUR / 2, HOUR / 2],
    ["one second before the end", SIGN_IN_TTL_SECONDS - 1, 1],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("%s the next token lives as long as allowed", (_name, age, expected) => {
    const lifetime = expectDefined(continueSignIn(signInAgedSeconds(age)));

    expect(lifetime.expiresAt - lifetime.issuedAt).toBe(expected);
    expect(lifetime.signIn).toEqual({ authTime: NOW - age, sid: SID });
  });

  it.each([
    ["with sign-in claims", { auth_time: NOW + 2, sid: SID }],
    ["from before the sign-in claims", {}],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("stays readable when a replica two seconds behind renews a token %s", (_name, claims) => {
    const token = sign({ iat: NOW + 2, exp: NOW + 2 + HOUR, ...claims });
    const presented = expectDefined(controller.readSignIn(token));
    const lifetime = expectDefined(continueSignIn(presented));
    const renewed = controller.issueSessionCookie(session, lifetime);

    // Signing out reads the renewed token to end this sign-in.
    expect(controller.readSignIn(renewed.token)).toEqual({
      ...lifetime.signIn,
      singleRenewal: false,
      tokenEndsAt: NOW + 2 + SIGN_IN_TTL_SECONDS,
    });
    expect(lifetime.signIn.authTime).toBe(NOW + 2);
    expect(renewed.setCookieHeader).toContain(`Max-Age=${SESSION_TTL_SECONDS}`);
  });

  it.each([SIGN_IN_TTL_SECONDS, SIGN_IN_TTL_SECONDS + 1])(
    "gives nothing after %d seconds",
    (age) => {
      expect(continueSignIn(signInAgedSeconds(age))).toBeNull();
    },
  );
});

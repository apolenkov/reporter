import { AUTH_COOKIE_NAME } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import proxy, { config } from "./src/proxy";

// Helpers — build a request-shaped stub that satisfies the subset of
// NextRequest the proxy actually touches.

type CookieJar = Record<string, string>;

function makeRequest(
  pathname: string,
  search = "",
  cookies: CookieJar = {},
): import("next/server").NextRequest {
  const url = `http://localhost:3000${pathname}${search}`;
  const cookieApi = {
    has: (name: string) => Object.hasOwn(cookies, name),
    get: (name: string) =>
      Object.hasOwn(cookies, name) ? { name, value: cookies[name] } : undefined,
  };
  const nextUrl = {
    pathname,
    search,
    href: url,
  };
  // Cast through unknown — proxy only uses .cookies.has, .nextUrl, and .url.
  return {
    url,
    nextUrl,
    cookies: cookieApi,
  } as unknown as import("next/server").NextRequest;
}

// Env helpers

const ORIGINAL_AUTH_STUB = process.env.NEXT_PUBLIC_AUTH_STUB;

beforeEach(() => {
  // Default to non-stub mode for these tests; individual tests opt into stub.
  process.env.NEXT_PUBLIC_AUTH_STUB = "false";
});

afterEach(() => {
  if (ORIGINAL_AUTH_STUB === undefined) {
    delete process.env.NEXT_PUBLIC_AUTH_STUB;
  } else {
    process.env.NEXT_PUBLIC_AUTH_STUB = ORIGINAL_AUTH_STUB;
  }
  vi.restoreAllMocks();
});

describe("apps/web/src/proxy.ts — auth guard", () => {
  it("redirects to /?next=<path> when no session cookie and AUTH_STUB!=true", () => {
    const req = makeRequest("/reporter/report");
    const response = proxy(req);

    // NextResponse.redirect returns a Response with status 307 and a Location header.
    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/?next=");
    // %2F is the URL-encoded form of /
    expect(location).toMatch(/next=%2Freporter%2Freport/);
  });

  it("preserves query string in next= param", () => {
    const req = makeRequest("/reporter/report", "?period=2026-W17");
    const response = proxy(req);

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    // searchParams.set encodes the entire string value, so '?' becomes '%3F'.
    expect(location).toMatch(/next=%2Freporter%2Freport%3Fperiod%3D2026-W17/);
  });

  it("passes through when a JWT-shaped session cookie is present", () => {
    // Three dot-separated base64-ish segments, total length > 20.
    const validShapeJwt = "aaaaaaaaaa.bbbbbbbbbb.cccccccccc";
    const req = makeRequest("/reporter/report", "", {
      [AUTH_COOKIE_NAME]: validShapeJwt,
    });
    const response = proxy(req);

    // NextResponse.next() returns 200 with no Location.
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("redirects when session cookie value is empty string", () => {
    const req = makeRequest("/reporter/report", "", {
      [AUTH_COOKIE_NAME]: "",
    });
    const response = proxy(req);

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/?next=");
  });

  it.each([
    {
      label: "non-JWT-shaped (no dots)",
      cookie: "invalid",
    },
    {
      // Two-segment value (only one dot) — must be rejected.
      label: "wrong segment count (one dot / two parts)",
      cookie: "header.payloadbutnosignature",
    },
    {
      // 3 segments separated by dots, but length 14 (≤ 20).
      label: "JWT-shaped but too short (≤20 chars)",
      cookie: "jwt.token.here",
    },
  ] as const)("redirects when session cookie is $label", ({ cookie }) => {
    const req = makeRequest("/reporter/report", "", {
      [AUTH_COOKIE_NAME]: cookie,
    });
    const response = proxy(req);

    expect(response.status).toBe(307);
    expect(response.headers.get("location") ?? "").toContain("/?next=");
  });

  it("redirects no-cookie protected pages even when NEXT_PUBLIC_AUTH_STUB=true", () => {
    process.env.NEXT_PUBLIC_AUTH_STUB = "true";

    const req = makeRequest("/reporter/report"); // no cookie
    const response = proxy(req);

    expect(response.status).toBe(307);
    expect(response.headers.get("location") ?? "").toMatch(
      /next=%2Freporter%2Freport/,
    );
  });

  describe("/pdf-exports route protection", () => {
    it("redirects to /?next=/pdf-exports when no session cookie", () => {
      const req = makeRequest("/pdf-exports");
      const response = proxy(req);

      expect(response.status).toBe(307);
      const location = response.headers.get("location") ?? "";
      expect(location).toContain("/?next=");
      expect(location).toMatch(/next=%2Fpdf-exports/);
    });

    it("preserves query string in next= param", () => {
      const req = makeRequest("/pdf-exports", "?jobId=job-42");
      const response = proxy(req);

      expect(response.status).toBe(307);
      const location = response.headers.get("location") ?? "";
      expect(location).toMatch(/next=%2Fpdf-exports%3FjobId%3Djob-42/);
    });

    it.each([
      {
        label: "non-JWT-shaped (no dots)",
        cookie: "invalid",
      },
      {
        label: "wrong segment count (one dot / two parts)",
        cookie: "header.payloadbutnosignature",
      },
      {
        label: "JWT-shaped but too short (≤20 chars)",
        cookie: "jwt.token.here",
      },
      {
        label: "empty string",
        cookie: "",
      },
    ] as const)(
      "redirects to /?next=/pdf-exports when session cookie is $label",
      ({ cookie }) => {
        const req = makeRequest("/pdf-exports", "", {
          [AUTH_COOKIE_NAME]: cookie,
        });
        const response = proxy(req);

        expect(response.status).toBe(307);
        expect(response.headers.get("location") ?? "").toMatch(
          /next=%2Fpdf-exports/,
        );
      },
    );

    it("passes through when a JWT-shaped session cookie is present", () => {
      const validShapeJwt = "aaaaaaaaaa.bbbbbbbbbb.cccccccccc";
      const req = makeRequest("/pdf-exports", "", {
        [AUTH_COOKIE_NAME]: validShapeJwt,
      });
      const response = proxy(req);

      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
    });
  });
});

describe("apps/web/src/proxy.ts — legacy /lead redirect", () => {
  it.each([
    ["/lead", "", "/reporter"],
    ["/lead/report", "", "/reporter/report"],
    [
      "/lead/report/a0000000-0000-4000-8000-000000000001",
      "?tab=slides&mode=slides",
      "/reporter/report/a0000000-0000-4000-8000-000000000001?tab=slides&mode=slides",
    ],
    ["/lead/report/abc/preview", "", "/reporter/report/abc/preview"],
  ])("%s%s redirects permanently to %s", (pathname, search, target) => {
    const response = proxy(makeRequest(pathname, search));

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `http://localhost:3000${target}`,
    );
  });

  it("redirects before the session check, so a signed-in request also moves", () => {
    const validShapeJwt = "aaaaaaaaaa.bbbbbbbbbb.cccccccccc";
    const response = proxy(
      makeRequest("/lead/report", "?x=1", {
        [AUTH_COOKIE_NAME]: validShapeJwt,
      }),
    );

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/reporter/report?x=1",
    );
  });

  it.each(["/leader", "/leads/report", "/reporter/lead"])(
    "%s is not rewritten",
    (pathname) => {
      const response = proxy(makeRequest(pathname));
      expect(response.status).not.toBe(308);
    },
  );
});

describe("apps/web/src/proxy.ts — config matcher", () => {
  it("exports a config object with every protected route matcher", () => {
    expect(config).toBeDefined();
    expect(Array.isArray(config.matcher)).toBe(true);
    expect(config.matcher).toHaveLength(7);
  });

  it("matcher is a positive allowlist of protected prefixes", () => {
    const matcher = config.matcher;
    // Each entry is one of the protected prefixes with a :path*
    // suffix. Order is not significant; assert membership.
    expect(matcher).toEqual(
      expect.arrayContaining([
        "/reporter/:path*",
        "/lead/:path*",
        "/head/:path*",
        "/reports/:path*",
        "/admin/:path*",
        "/pdf-exports/:path*",
        "/feedback/:path*",
      ]),
    );
    // Every entry begins with one of the protected prefixes.
    for (const entry of matcher) {
      expect(entry).toMatch(
        /^\/(reporter|lead|head|reports|admin|pdf-exports|feedback)\//,
      );
    }
  });

  it("matcher does not include excluded routes (_next, api, trpc, auth, favicon)", () => {
    const matcher = config.matcher;
    // The allowlist must not mention any route that is intentionally
    // unprotected by the proxy (those handle their own auth or are static).
    for (const entry of matcher) {
      expect(entry).not.toMatch(/_next/);
      expect(entry).not.toMatch(/(^|\/)api(\/|$)/);
      expect(entry).not.toMatch(/trpc/);
      expect(entry).not.toMatch(/(^|\/)auth(\/|$)/);
      expect(entry).not.toMatch(/favicon/);
    }
  });
});

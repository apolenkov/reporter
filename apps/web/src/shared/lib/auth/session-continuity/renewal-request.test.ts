import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestRenewal } from "./renewal-request";

const NOW = Date.parse("2026-03-04T09:00:00Z");
const HOUR = 3_600_000;
const ends = { sessionEndsAt: NOW + HOUR, signInEndsAt: NOW + 10 * HOUR, clockLead: 0 };
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("requestRenewal", () => {
  it("sends the marked request without a body and returns the ends", async () => {
    fetchMock.mockResolvedValue(Response.json(ends));

    expect(await requestRenewal()).toEqual({ status: "renewed", ends });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/auth/renew", {
      method: "POST",
      credentials: "include",
      headers: { "X-Session-Renew": "1" },
      signal: expect.any(AbortSignal) as AbortSignal,
    });
  });

  it("moves the ends to this computer's clock when it runs ahead of the server", async () => {
    const date = new Date(NOW - HOUR).toUTCString();
    fetchMock.mockResolvedValue(Response.json(ends, { headers: { date } }));

    expect(await requestRenewal()).toEqual({
      status: "renewed",
      ends: { sessionEndsAt: NOW + 2 * HOUR, signInEndsAt: NOW + 11 * HOUR, clockLead: HOUR },
    });
  });

  it("tells a refused sign-in from a failure that may pass", async () => {
    for (const status of [401, 403]) {
      fetchMock.mockResolvedValueOnce(new Response(null, { status }));
      expect(await requestRenewal()).toEqual({ status: "ended" });
    }

    for (const status of [429, 502, 503]) {
      fetchMock.mockResolvedValueOnce(new Response(null, { status }));
      expect(await requestRenewal()).toEqual({ status: "failed" });
    }
  });

  it("keeps the end of the present session that comes with a failure", async () => {
    fetchMock.mockResolvedValue(Response.json(ends, { status: 503 }));

    expect(await requestRenewal()).toEqual({ status: "failed", ends });
  });

  it("counts a broken answer and a lost connection as a failure", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ sessionEndsAt: "soon" }));
    expect(await requestRenewal()).toEqual({ status: "failed" });

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await requestRenewal()).toEqual({ status: "failed" });
  });
});

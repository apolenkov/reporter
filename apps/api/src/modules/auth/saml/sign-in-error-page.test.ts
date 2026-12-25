import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import express from "express";
import type { Redis } from "ioredis";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  metricsRegistry,
  rateLimitHitsTotal,
} from "../../../infrastructure/metrics/metrics.registry.js";
import { createRateLimits } from "../../../infrastructure/throttler/rate-limit.middleware.js";
import { createNullLogger } from "../../../lib/logger/logger.js";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createFakeRedisCall } from "../../../test-utils/fake-redis-call.js";
import { createSignInRefusalPage } from "./sign-in-error-page.js";

const SIGN_IN_LIMIT = 5;

const servers: Server[] = [];

// The production limiter with nothing but a terminal answer behind it.
async function startLimitedAuth(frontendUrl: string): Promise<void> {
  const { authLimiter } = await createRateLimits({
    logger: createNullLogger(),
    isTest: false,
    redis: createFakeRedisCall() as unknown as Redis,
  });
  const app = express();
  app.disable("x-powered-by");
  app.use(createSignInRefusalPage(frontendUrl));
  // Express passes request, response and next by position; the unused ones must keep their slots.
  app.use("/auth", authLimiter, (_req, res) => {
    res.sendStatus(204);
  });
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => {
      resolve(listening);
    });
  });
  servers.push(server);
}

function send(method: string, path: string): Promise<Response> {
  const { port } = expectDefined(servers.at(-1)).address() as AddressInfo;
  return fetch(`http://127.0.0.1:${port}${path}`, { method, redirect: "manual" });
}

async function useUpTheLimit(): Promise<void> {
  const answers = await Promise.all(
    Array.from({ length: SIGN_IN_LIMIT }, () => send("GET", "/auth/saml/login")),
  );
  expect(answers.map(({ status }) => status)).toEqual(Array(SIGN_IN_LIMIT).fill(204));
}

beforeEach(() => {
  metricsRegistry.resetMetrics();
});

function stop(server: Server): Promise<void> {
  return new Promise<void>((resolve) => {
    server.closeAllConnections();
    server.close(() => {
      resolve();
    });
  });
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map(stop));
});

describe("sign-in over the rate limit", () => {
  it.each([
    ["GET", "/auth/saml/login", "https://app.example.com"],
    ["GET", "/auth/saml/login?next=%2Freports", "https://app.example.com/"],
    ["POST", "/auth/saml/callback", "https://app.example.com"],
  ])("opens the error page for %s %s (frontendUrl %s)", async (method, path, frontendUrl) => {
    await startLimitedAuth(frontendUrl);
    await useUpTheLimit();

    const refused = await send(method, path);

    expect(refused.status).toBe(302);
    expect(refused.headers.get("location")).toBe(
      "https://app.example.com/auth/error?reason=too_many_attempts",
    );
    expect(refused.headers.get("retry-after")).toBe("60");
    expect(await refused.text()).not.toContain("rate_limit_exceeded");
  });

  it.each([
    ["POST", "/auth/logout"],
    ["POST", "/auth/saml/login"],
    ["GET", "/auth/dev-login"],
  ])("keeps the JSON answer for %s %s", async (method, path) => {
    await startLimitedAuth("https://app.example.com");
    await useUpTheLimit();

    const refused = await send(method, path);

    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ error: "rate_limit_exceeded" });
  });

  it("still counts a refused navigation", async () => {
    await startLimitedAuth("https://app.example.com");
    await useUpTheLimit();

    await send("GET", "/auth/saml/login");

    const { values } = await rateLimitHitsTotal.get();
    expect(values).toEqual([expect.objectContaining({ labels: { bucket: "auth" }, value: 1 })]);
  });
});

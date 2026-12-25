import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { INestApplication } from "@nestjs/common";
import type { Request, RequestHandler, Response } from "express";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../infrastructure/prisma/prisma.service";
import type { AppLogger } from "../lib/logger/logger";
import type { AutoCarryOverOutcome } from "../modules/carry-over/index.js";

const createSignInRefusalPage = vi.hoisted(() => vi.fn<(frontendUrl: string) => RequestHandler>());

vi.mock("../modules/auth/index.js", () => ({
  createAuthController: vi.fn(() => ({})),
  createSamlStrategy: vi.fn(),
  createSamlStrategyOptions: vi.fn(),
  createSignInRefusalPage,
  hasSamlEnv: vi.fn(() => false),
  mountAuthRoutes: vi.fn(),
  mountSessionRenewal: vi.fn(),
}));

vi.mock("../modules/admin/index.js", () => ({
  SessionRevocationService: vi.fn(),
}));

vi.mock("../lib/dev-auth-fence/human-session", () => ({
  resolveHumanSession: vi.fn(),
}));

vi.mock("./lead-workspace-provisioner/lead-workspace-provisioner", () => ({
  createProvisionLeadWorkspace: vi.fn(() => vi.fn()),
}));

vi.mock("../lib/audit-logger", () => ({
  createAuditLogger: vi.fn(() => ({})),
}));

import {
  mountAuthRoutes as mockedMountAuthRoutes,
  mountSessionRenewal as mockedMountSessionRenewal,
} from "../modules/auth/index.js";
import { mountAuthIngress } from "./auth-ingress.js";

const terminalHits: string[] = [];

function createLogger(): AppLogger {
  const logger: AppLogger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: () => logger,
  };
  return logger;
}

function ingressDeps(app: express.Express) {
  return {
    app: { get: () => ({}) } as unknown as INestApplication,
    expressApp: app,
    logger: createLogger(),
    prisma: {} as unknown as PrismaService,
    autoCarryOver: vi.fn((targetReportId: string): Promise<AutoCarryOverOutcome> =>
      Promise.resolve({ status: "skipped", targetReportId, reason: "no-prior-period" }),
    ),
  };
}

// Express fixes the (req, res, next) middleware shape; req and res stay as placeholders.
const passThrough: RequestHandler = (_req, _res, next) => {
  next();
};

async function listen(app: express.Express): Promise<Server> {
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  return server;
}

async function close(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

beforeEach(() => {
  terminalHits.length = 0;
  vi.stubEnv("FRONTEND_URL", "https://app.example.com");
  createSignInRefusalPage.mockReturnValue(passThrough);
  vi.mocked(mockedMountSessionRenewal).mockImplementation((expressApp, { renewLimiter }) => {
    // Express passes request, response and next by position; the unused ones must keep their slots.
    expressApp.post("/auth/renew", renewLimiter, (_req, res) => {
      terminalHits.push("renew");
      res.sendStatus(200);
    });
  });
  vi.mocked(mockedMountAuthRoutes).mockImplementation((expressApp) => {
    // Express passes request, response and next by position; the unused ones must keep their slots.
    expressApp.get("/auth/dev-login", (_req, res) => {
      terminalHits.push("dev-login");
      res.sendStatus(200);
    });
    // Express passes request, response and next by position; the unused ones must keep their slots.
    expressApp.post("/auth/logout", (_req, res) => {
      terminalHits.push("logout");
      res.sendStatus(200);
    });
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("mountAuthIngress", () => {
  it.each([
    ["GET", "/auth/dev-login", "dev-login"],
    ["POST", "/auth/logout", "logout"],
  ] as const)("rate-limits %s %s before the terminal handler", async (method, path, terminal) => {
    const app = express();
    const limiterPaths: string[] = [];
    const authLimiter = vi.fn<RequestHandler>((req: Request, res: Response) => {
      limiterPaths.push(req.path);
      res.status(429).send("rate limited");
    });

    mountAuthIngress({ ...ingressDeps(app), authLimiter, renewLimiter: passThrough });

    const server = await listen(app);
    const { port } = server.address() as AddressInfo;

    try {
      const response = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
      });

      expect(response.status).toBe(429);
      expect(limiterPaths).toEqual([path.slice("/auth".length)]);
      expect(terminalHits).not.toContain(terminal);
    } finally {
      await close(server);
    }
  });

  it("names the refusal page before the sign-in limiter answers", async () => {
    const app = express();
    const order: string[] = [];
    // Express passes request, response and next by position; the unused ones must keep their slots.
    createSignInRefusalPage.mockReturnValue((_req, _res, next) => {
      order.push("refusal page");
      next();
    });
    // Express passes request, response and next by position; the unused ones must keep their slots.
    const authLimiter: RequestHandler = (_req, res) => {
      order.push("limiter");
      res.sendStatus(429);
    };
    mountAuthIngress({ ...ingressDeps(app), authLimiter, renewLimiter: passThrough });

    const server = await listen(app);
    const { port } = server.address() as AddressInfo;
    try {
      await fetch(`http://127.0.0.1:${port}/auth/dev-login`);

      expect(createSignInRefusalPage).toHaveBeenCalledWith("https://app.example.com");
      expect(order).toEqual(["refusal page", "limiter"]);
    } finally {
      await close(server);
    }
  });

  it("counts a renewal in its own limiter and never in the sign-in one", async () => {
    const app = express();
    const authLimiter = vi.fn(passThrough);
    const renewLimiter = vi.fn(passThrough);
    mountAuthIngress({ ...ingressDeps(app), authLimiter, renewLimiter });

    const server = await listen(app);
    const { port } = server.address() as AddressInfo;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/auth/renew`, { method: "POST" });

      expect(response.status).toBe(200);
      expect(terminalHits).toEqual(["renew"]);
      expect(renewLimiter).toHaveBeenCalledOnce();
      expect(authLimiter).not.toHaveBeenCalled();
    } finally {
      await close(server);
    }
  });
});

import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import type { INestApplication } from "@nestjs/common";
import { AUTH_COOKIE_NAME, PDF_EXPORT_QUEUE_NAME, type UserSession } from "@weeklyreport/shared";
import type { Express, NextFunction, Request, RequestHandler, Response } from "express";

import { readRequestCookie } from "../../lib/logger/request-boundary.js";
import { SessionRevocationService } from "../../modules/admin/index.js";
import { createAuthController } from "../../modules/auth/index.js";
import { readLiveAccess } from "../../modules/auth/index.js";
import type { EnvConfig } from "../config/env.schema.js";
import { PrismaService } from "../prisma/prisma.service";
import { QueueRegistry } from "./pdf-export/queue-registry.js";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

interface RequireHeadDeps {
  verifySessionToken: (token: string) => UserSession;
  prisma: PrismaService;
  sessionRevocation: Pick<SessionRevocationService, "isRevoked">;
  sessionCookieName: string;
}

// Only token-verification failure means "invalid session" (401). A rejected
// readLiveAccess read is a server fault and must propagate to the 500
// path, never masquerade as a bad session.
function readGuardSession(
  deps: RequireHeadDeps,
  token: string,
): { ok: true; session: UserSession } | { ok: false } {
  try {
    return { ok: true, session: deps.verifySessionToken(token) };
  } catch {
    return { ok: false };
  }
}

// Re-check revoked/deactivated and the live role via readLiveAccess so a
// deactivated or demoted head loses queue admin immediately (not for the JWT TTL). Express 5 awaits async
// handlers; a rejected Prisma read propagates to the error handler as a 500.
export function createRequireHeadGuard(deps: RequireHeadDeps): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // Read the cookie under the same resolved name the set/clear/read paths use
    // (uses the shared canonical cookie name), finishing the cookie-name dedup.
    const token = readRequestCookie(req, deps.sessionCookieName);

    if (!token) {
      res.status(HTTP_UNAUTHORIZED).json({ error: "Authentication required" });
      return;
    }

    const verified = readGuardSession(deps, token);
    if (!verified.ok) {
      res.status(HTTP_UNAUTHORIZED).json({ error: "Invalid session" });
      return;
    }

    const live = await readLiveAccess(verified.session.userId, deps.prisma, deps.sessionRevocation);
    if (!live) {
      res.status(HTTP_UNAUTHORIZED).json({ error: "Session no longer valid" });
      return;
    }

    if (live.role !== "head") {
      res.status(HTTP_FORBIDDEN).json({ error: "Head role required" });
      return;
    }

    next();
  };
}

export function mountBullBoard(app: INestApplication, env: EnvConfig): void {
  const registry = app.get(QueueRegistry);

  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath("/admin/queues");

  // recover-orphaned-pdf-exports: a manual PDF retry must run the generation
  // transition, so the board's direct job.retry() endpoint is refused for
  // pdf-export. readOnlyMode makes the installed write handlers answer 405
  // before touching the queue; the other queues keep their writable board.
  createBullBoard({
    queues: registry.names.map(
      (name) =>
        new BullMQAdapter(registry.get(name), {
          readOnlyMode: name === PDF_EXPORT_QUEUE_NAME,
        }),
    ),
    serverAdapter,
  });

  const authController = createAuthController(env);

  // DI-managed singletons (non-strict, app-wide): Prisma is @Global and
  // SessionRevocationService is from AdminModule — reusing them keeps
  // onModuleDestroy intact; `new` would leak an unmanaged ioredis client.
  const requireHead = createRequireHeadGuard({
    verifySessionToken: (token) => authController.verifySessionToken(token),
    prisma: app.get(PrismaService),
    sessionRevocation: app.get(SessionRevocationService),
    sessionCookieName: AUTH_COOKIE_NAME,
  });

  const expressApp = app.getHttpAdapter().getInstance() as Express;
  // @bull-board/express types getRouter() loosely (any); it is an Express router
  // at runtime, so narrow it to RequestHandler for the typed `use` overload.
  const queuesRouter = serverAdapter.getRouter() as RequestHandler;
  expressApp.use("/admin/queues", requireHead, queuesRouter);
}

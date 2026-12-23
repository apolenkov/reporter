import type { INestApplication } from "@nestjs/common";
import * as Sentry from "@sentry/nestjs";
import type { Express, RequestHandler } from "express";

import type { PrismaService } from "../infrastructure/prisma/prisma.service";
import { createAuditLogger } from "../lib/audit-logger";
import { requireEnv } from "../lib/dev-auth-fence/env";
import { resolveHumanSession } from "../lib/dev-auth-fence/human-session";
import type { AppLogger } from "../lib/logger/logger";
import { SessionRevocationService } from "../modules/admin/index.js";
import {
  createAuthController,
  createSamlStrategy,
  createSamlStrategyOptions,
  createSignInRefusalPage,
  hasSamlEnv,
  mountAuthRoutes,
  mountSessionRenewal,
} from "../modules/auth/index.js";
import type { AutoCarryOverOutcome } from "../modules/carry-over/index.js";
import { createProvisionLeadWorkspace } from "./lead-workspace-provisioner/lead-workspace-provisioner";

// No SAML env → dev-login only (prod fence + mountAuthRoutes refuse boot if
// both off). Any SAML var present → real strategy; partial set fails via requireEnv.
function resolveSamlStrategy(logger: AppLogger) {
  if (!hasSamlEnv(process.env)) {
    logger.warn(
      "SAML configuration is absent — POST /auth/saml/callback answers 503; development login remains available",
    );
    return undefined;
  }
  return createSamlStrategy(createSamlStrategyOptions(process.env));
}

interface AuthIngressDeps {
  app: INestApplication;
  expressApp: Express;
  logger: AppLogger;
  prisma: PrismaService;
  autoCarryOver: (targetReportId: string) => Promise<AutoCarryOverOutcome>;
  authLimiter: RequestHandler;
  renewLimiter: RequestHandler;
}

function createSignInFailureReporter(logger: AppLogger): (error: unknown) => void {
  return (error) => {
    // The message may name the account, so the log keeps only the kind of the failure.
    logger.error("Sign-in failed after the identity provider confirmed the user", {
      errorName: error instanceof Error ? error.name : typeof error,
    });
    Sentry.captureException(error);
  };
}

export function mountAuthIngress(deps: AuthIngressDeps): void {
  const { app, expressApp, logger, prisma, autoCarryOver, authLimiter, renewLimiter } = deps;

  const samlStrategy = resolveSamlStrategy(logger);
  const authCtrl = createAuthController(process.env);
  const auditLogger = createAuditLogger(logger);
  const sessionRevocation = app.get(SessionRevocationService);

  // Ahead of the sign-in limiter: renewals are counted per person in a bucket of their own.
  mountSessionRenewal(expressApp, {
    authController: authCtrl,
    auditLogger,
    signInRevocation: sessionRevocation,
    resolveSession: (token, verifySessionToken) =>
      resolveHumanSession(token, { verifySessionToken, sessionRevocation, prisma }),
    renewLimiter,
    env: process.env,
  });
  expressApp.use(createSignInRefusalPage(requireEnv(process.env, "FRONTEND_URL")));
  expressApp.use("/auth", authLimiter);
  mountAuthRoutes(expressApp, samlStrategy, {
    authController: authCtrl,
    prisma,
    env: process.env,
    signInRevocation: sessionRevocation,
    provisionLeadWorkspace: createProvisionLeadWorkspace({ app, prisma, autoCarryOver }),
    auditLogger,
    reportSignInFailure: createSignInFailureReporter(logger),
  });
}

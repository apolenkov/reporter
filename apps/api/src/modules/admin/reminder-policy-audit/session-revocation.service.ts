import type { OnModuleDestroy } from "@nestjs/common";
import { Inject, Injectable } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { Redis } from "ioredis";

import { sessionRevocationFailuresTotal } from "../../../infrastructure/metrics/metrics.registry.js";
import { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { lockUser } from "../../../lib/saml-env-keys/user-activity-assignment.js";

export interface SessionRevocationDependencies {
  readonly redis: Redis;
  readonly logger: AppLogger;
}

const SCAN_PAGE_SIZE = 100;

export const SESSION_REVOCATION_DEPS = Symbol("SessionRevocationDeps");

// Fail-open Redis set of revoked userIds: isActive DB flag is authoritative;
// Redis is a fast-path so in-flight JWTs are rejected without waiting for expiry.
@Injectable()
export class SessionRevocationService implements OnModuleDestroy {
  private static readonly KEY = "weeklyreport:revoked";
  private static readonly ENDED_SIGN_IN_PREFIX = "weeklyreport:ended-sign-in:";

  private readonly redis: Redis;
  private readonly logger: AppLogger;
  private sweepInFlight = false;

  constructor(
    @Inject(SESSION_REVOCATION_DEPS) deps: SessionRevocationDependencies,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {
    this.redis = deps.redis;
    this.logger = deps.logger;
  }

  // The degraded fast path must stay observable (warn log + metric) even
  // though it stays non-fatal: an outage silently weakening revocation would
  // otherwise be invisible until an in-flight JWT survives a deactivation.
  private observeFailure(operation: string, error: unknown): void {
    sessionRevocationFailuresTotal.inc({ operation });
    this.logger.warn("session-revocation redis failed; fast path degraded", {
      phase: "auth.session-revocation",
      operation,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }

  // Best-effort — Redis outage must not block the Prisma write.
  readonly revokeSession = async (userId: string): Promise<void> => {
    try {
      await this.redis.sadd(SessionRevocationService.KEY, userId);
    } catch (error) {
      // Non-fatal: isActive=false is authoritative; Redis is a fast-path cache.
      this.observeFailure("revoke", error);
    }
  };

  readonly restoreSession = async (userId: string): Promise<void> => {
    try {
      await this.redis.srem(SessionRevocationService.KEY, userId);
    } catch (error) {
      // Non-fatal to activation, but the revoked-set entry may remain until a
      // later restore succeeds.
      this.observeFailure("restore", error);
    }
  };

  // Activation's immediate SREM is best-effort: a Redis outage at that moment
  // leaves a stale member that bars the still-active user once Redis recovers
  // (the revoked check runs before the DB read). This bounded sweep converges
  // the set to the durable isActive state — no TTL, no second admin click.
  @Cron(CronExpression.EVERY_HOUR, { timeZone: "UTC", waitForCompletion: true })
  async reconcileRevokedSet(): Promise<void> {
    // One sweep per process: waitForCompletion covers Nest's own re-entry,
    // and the flag guards any manual invocation while a sweep is running.
    if (this.sweepInFlight) return;
    this.sweepInFlight = true;
    try {
      const scan = { cursor: "0" };
      do {
        const [next, members] = await this.redis.sscan(
          SessionRevocationService.KEY,
          scan.cursor,
          "COUNT",
          SCAN_PAGE_SIZE,
        );
        await this.releaseActiveMembers(members);
        scan.cursor = next;
      } while (scan.cursor !== "0");
    } catch (error) {
      // SSCAN outage: the whole sweep retries on the next tick.
      this.observeFailure("reconcile", error);
    } finally {
      this.sweepInFlight = false;
    }
  }

  private async releaseActiveMembers(members: readonly string[]): Promise<void> {
    for (const member of members) {
      // Per-member failure defers only that member to the next sweep.
      await this.releaseIfActive(member).catch((error: unknown) => {
        this.observeFailure("reconcile-member", error);
      });
    }
  }

  // Releases a member only while its identity row lock is held: FOR NO KEY
  // UPDATE serializes with a concurrent deactivate UPDATE, so the isActive
  // re-read sees the durable state and a racing deactivate cannot slip a
  // commit between our read and the SREM. Inactive and missing users are
  // never released — the DB flag bars them anyway.
  private async releaseIfActive(member: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const exists = await lockUser(tx, member);
      if (!exists) return;
      const user = await tx.user.findUnique({
        where: { id: member },
        select: { isActive: true },
      });
      if (user?.isActive !== true) return;
      try {
        await this.redis.srem(SessionRevocationService.KEY, member);
      } catch (error) {
        // Retryable next sweep; the lock commit is harmless either way.
        this.observeFailure("reconcile-release", error);
      }
    });
  }

  // Fail-open on Redis error so an outage does not lock out all users.
  readonly isRevoked = async (userId: string): Promise<boolean> => {
    try {
      const result = await this.redis.sismember(SessionRevocationService.KEY, userId);
      return result === 1;
    } catch (error) {
      this.observeFailure("check", error);
      return false;
    }
  };

  // Best-effort: a sign-out clears the cookie even when Redis cannot record it.
  readonly endSignIn = async (sid: string, secondsLeft: number): Promise<void> => {
    if (secondsLeft <= 0) return;
    try {
      await this.redis.set(this.endedSignInKey(sid), "1", "EX", secondsLeft);
    } catch (error) {
      this.observeFailure("end-sign-in", error);
    }
  };

  // Unlike isRevoked this fails closed: refusing a renewal only leaves the
  // session its current hour, while guessing could prolong a stolen token.
  readonly isSignInEnded = async (sid: string): Promise<boolean> => {
    try {
      return (await this.redis.exists(this.endedSignInKey(sid))) === 1;
    } catch (error) {
      this.observeFailure("check-sign-in", error);
      throw error;
    }
  };

  // True for the first caller only; a sign-out recorded earlier also refuses.
  readonly claimSingleRenewal = async (sid: string, secondsLeft: number): Promise<boolean> => {
    if (secondsLeft <= 0) return false;
    try {
      const claimed = await this.redis.set(this.endedSignInKey(sid), "1", "EX", secondsLeft, "NX");
      return claimed === "OK";
    } catch (error) {
      this.observeFailure("claim-renewal", error);
      throw error;
    }
  };

  private endedSignInKey(sid: string): string {
    return `${SessionRevocationService.ENDED_SIGN_IN_PREFIX}${sid}`;
  }

  readonly onModuleDestroy = async (): Promise<void> => {
    await this.redis.quit().catch(() => undefined);
  };
}

import { SYSTEM_ACTOR_ID } from "./actor-sentinels.js";
import type { AuditEvent, AuditLogger } from "./audit-logger-types.js";

// Funnel forces event against AuditEvent; satisfies-envelope would reject
// per-event fields as excess properties.
export type AuditEmit = (
  level: "info" | "warn",
  payload: { event: AuditEvent } & Record<string, unknown>,
) => void;

type ActorFields = Pick<Parameters<AuditLogger["loginSuccess"]>[0], "userId" | "role" | "ip">;

function pickActor(input: ActorFields): ActorFields {
  return { userId: input.userId, role: input.role, ip: input.ip };
}

function createSessionAuditEvents(emit: AuditEmit): Pick<AuditLogger, "logout" | "sessionRenewed"> {
  return {
    logout(input) {
      emit("info", {
        event: "logout",
        ...pickActor(input),
      });
    },
    sessionRenewed(input) {
      emit("info", {
        event: "session-renewed",
        ...pickActor(input),
      });
    },
  };
}

export function createAuthAuditEvents(
  emit: AuditEmit,
): Pick<AuditLogger, "loginSuccess" | "loginFail" | "logout" | "sessionRenewed"> {
  return {
    ...createSessionAuditEvents(emit),
    loginSuccess(input) {
      emit("info", {
        event: "login-success",
        ...pickActor(input),
      });
    },
    loginFail(input) {
      emit("warn", {
        event: "login-fail",
        ...pickActor(input),
        reason: input.reason,
      });
    },
  };
}

function createDenialAuditEvents(emit: AuditEmit): Pick<AuditLogger, "roleDenied" | "scopeDenied"> {
  return {
    roleDenied(input) {
      emit("warn", {
        event: "role-denied",
        ...pickActor(input),
        attemptedRole: input.attemptedRole,
      });
    },
    scopeDenied(input) {
      emit("warn", {
        event: "scope-denied",
        ...pickActor(input),
        attemptedScope: input.attemptedScope,
        resourceId: input.resourceId,
      });
    },
  };
}

export function createAuthorizationAuditEvents(
  emit: AuditEmit,
): Pick<AuditLogger, "roleDenied" | "scopeDenied" | "scopeAccessed"> {
  return {
    ...createDenialAuditEvents(emit),
    scopeAccessed(input) {
      emit("info", {
        event: "scope-accessed",
        ...pickActor(input),
        accessedScope: input.accessedScope,
        productIds: input.productIds,
        groupIds: input.groupIds,
        resourceId: input.resourceId,
      });
    },
  };
}

export function createMutationAuditEvents(emit: AuditEmit): Pick<AuditLogger, "mutation"> {
  return {
    mutation(input) {
      emit(input.status === "success" ? "info" : "warn", {
        event: "mutation",
        ...pickActor(input),
        procedure: input.procedure,
        ...(input.target !== undefined ? { target: input.target } : {}),
        ...(input.targets ? { targets: input.targets } : {}),
        ...(input.truncated ? { truncated: true } : {}),
        status: input.status,
        duration: input.duration,
        ...(input.reason ? { reason: input.reason } : {}),
      });
    },
  };
}

function createPolicyAuditEvents(
  emit: AuditEmit,
): Pick<AuditLogger, "policySave" | "policyRemove"> {
  return {
    policySave(input) {
      emit("info", {
        event: "admin.policy.save",
        ...pickActor(input),
        policyId: input.policyId,
        kind: input.kind,
        action: input.action,
      });
    },
    policyRemove(input) {
      emit("info", {
        event: "admin.policy.remove",
        ...pickActor(input),
        policyId: input.policyId,
      });
    },
  };
}

export function createAdminAuditEvents(
  emit: AuditEmit,
): Pick<AuditLogger, "policySave" | "policyRemove" | "organizationUpdate"> {
  return {
    ...createPolicyAuditEvents(emit),
    organizationUpdate(input) {
      emit("info", {
        event: "admin.organization.update",
        ...pickActor(input),
        previousShortName: input.previousShortName,
        previousFullName: input.previousFullName,
        nextShortName: input.nextShortName,
        nextFullName: input.nextFullName,
      });
    },
  };
}

// Cron-driven transitions have no actor; the envelope's actor fields carry the
// scheduler identity instead of a request principal.
const CRON_ACTOR = {
  userId: SYSTEM_ACTOR_ID,
  role: null,
  ip: "cron",
} as const;

function createPeriodTransitionAuditEvents(
  emit: AuditEmit,
): Pick<AuditLogger, "periodAutoPublish" | "periodAutoArchive"> {
  return {
    periodAutoPublish(input) {
      emit("info", {
        event: "period.auto-publish",
        ...CRON_ACTOR,
        periodId: input.periodId,
        missingSectionsCount: input.missingSectionsCount,
        from: input.from,
        to: input.to,
      });
    },
    periodAutoArchive(input) {
      emit("info", {
        event: "period.auto-archive",
        ...CRON_ACTOR,
        periodId: input.periodId,
        from: input.from,
        to: input.to,
      });
    },
  };
}

export function createPeriodCronAuditEvents(
  emit: AuditEmit,
): Pick<AuditLogger, "periodAutoCreate" | "periodAutoPublish" | "periodAutoArchive"> {
  return {
    ...createPeriodTransitionAuditEvents(emit),
    periodAutoCreate(input) {
      emit("info", {
        event: "period.auto-create",
        ...CRON_ACTOR,
        periodId: input.periodId,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        deadline: input.deadline,
        from: input.from,
        to: input.to,
      });
    },
  };
}

export function createPeriodManualAuditEvents(
  emit: AuditEmit,
): Pick<AuditLogger, "periodManualCreate" | "periodManualEdit"> {
  return {
    periodManualCreate(input) {
      emit("info", {
        event: "period.manual-create",
        ...pickActor(input),
        periodId: input.periodId,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        deadline: input.deadline,
        from: input.from,
        to: input.to,
      });
    },
    periodManualEdit(input) {
      emit("info", {
        event: "period.manual-edit",
        ...pickActor(input),
        periodId: input.periodId,
        changes: input.changes,
      });
    },
  };
}

import type {
  AdminReminderPolicyView,
  AdminReminderView,
} from "../../../model/admin-types/admin-types";

export const policyDeadline: AdminReminderPolicyView = {
  id: "b0000000-0000-4000-8000-000000000001",
  kind: "deadline",
  offsetMinutes: -1440,
  timezone: "Europe/Moscow",
  audience: "lead-with-draft",
  active: true,
  validFrom: new Date("2026-05-01T12:34:56.789Z"),
  validUntil: null,
};

export const policyEscalation: AdminReminderPolicyView = {
  id: "b0000000-0000-4000-8000-000000000002",
  kind: "escalation",
  offsetMinutes: 120,
  timezone: "Europe/Moscow",
  audience: "head-of-late",
  active: false,
  validFrom: new Date("2026-05-01T09:12:34.567+03:00"),
  validUntil: new Date("2026-12-31T23:59:59.999Z"),
};

// Far-future fire time so the next-send line is deterministic whatever day the
// suite runs.
export const futureRule: AdminReminderView = {
  policyId: policyDeadline.id,
  fireAt: new Date("2099-05-07T10:00:00.000Z"),
  active: true,
};

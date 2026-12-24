import {
  formatOrganizationMoment,
  HOURS_PER_DAY,
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { toIsoDateString } from "../../../../shared/lib/format/format-date";
import type { AdminReminderPolicyView, AdminReminderView } from "./admin-types";

const MAX_HOUR_OFFSET_DAYS = 2;
const MAX_HOUR_OFFSET_MINUTES = MAX_HOUR_OFFSET_DAYS * HOURS_PER_DAY * MINUTES_PER_HOUR;

const REMINDER_PRESET_SPECS = [
  {
    value: "deadline-leads",
    labelKey: "reminders.presets.deadlineLeads",
    kind: "deadline",
    audience: "lead-with-draft",
  },
  {
    value: "escalation-head",
    labelKey: "reminders.presets.escalationHead",
    kind: "escalation",
    audience: "head-of-late",
  },
] as const;

export type ReminderPreset = (typeof REMINDER_PRESET_SPECS)[number]["value"];

export interface ReminderPresetOption {
  readonly value: ReminderPreset;
  readonly label: string;
  readonly kind: AdminReminderPolicyView["kind"];
  readonly audience: AdminReminderPolicyView["audience"];
}

// The current product supports two concrete reminder workflows.
export function reminderPresets(locale: AppLocale = "en"): readonly ReminderPresetOption[] {
  const t = createTranslatorFor(locale, "adminOps");
  return REMINDER_PRESET_SPECS.map((spec) => ({
    value: spec.value,
    label: t(spec.labelKey),
    kind: spec.kind,
    audience: spec.audience,
  }));
}

export function presetForPolicy(
  kind: AdminReminderPolicyView["kind"],
  audience: AdminReminderPolicyView["audience"],
): ReminderPreset {
  const match = REMINDER_PRESET_SPECS.find(
    (preset) => preset.kind === kind && preset.audience === audience,
  );
  if (!match) {
    throw new Error(`Unsupported reminder policy: ${kind}/${audience}`);
  }
  return match.value;
}

export function presetPairing(preset: ReminderPreset): {
  kind: AdminReminderPolicyView["kind"];
  audience: AdminReminderPolicyView["audience"];
} {
  const found = REMINDER_PRESET_SPECS.find((p) => p.value === preset);
  if (!found) {
    throw new Error(`Unknown reminder preset: ${preset}`);
  }
  return { kind: found.kind, audience: found.audience };
}

export function describeRecipient(
  audience: AdminReminderPolicyView["audience"],
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "adminOps");
  switch (audience) {
    case "lead-with-draft":
      return t("reminders.recipients.leadWithDraft");
    case "head-of-late":
      return t("reminders.recipients.headOfLate");
  }
}

export const OFFSET_UNITS = ["minutes", "hours", "days"] as const;
export type OffsetUnit = (typeof OFFSET_UNITS)[number];

export function offsetUnitFactor(unit: OffsetUnit): number {
  switch (unit) {
    case "minutes":
      return 1;
    case "hours":
      return MINUTES_PER_HOUR;
    case "days":
      return MINUTES_PER_DAY;
  }
}

export function getOffsetUnit(minutes: number): OffsetUnit {
  const abs = Math.abs(minutes);
  if (abs <= 0) return "minutes";
  const wholeHours = abs % MINUTES_PER_HOUR === 0;
  if (wholeHours && abs <= MAX_HOUR_OFFSET_MINUTES) return "hours";
  if (abs % MINUTES_PER_DAY === 0) return "days";
  return wholeHours ? "hours" : "minutes";
}

export function getOffsetAmount(minutes: number, unit: OffsetUnit): number {
  return Math.abs(minutes) / offsetUnitFactor(unit);
}

const TIMING_KEYS = {
  hours: { before: "reminders.timing.hoursBefore", after: "reminders.timing.hoursAfter" },
  days: { before: "reminders.timing.daysBefore", after: "reminders.timing.daysAfter" },
  minutes: { before: "reminders.timing.minutesBefore", after: "reminders.timing.minutesAfter" },
} as const;

// Hours win up to their limit, then whole days, then plain minutes.
function timingAmount(abs: number): { unit: OffsetUnit; count: number } {
  if (abs % MINUTES_PER_HOUR === 0 && abs <= MAX_HOUR_OFFSET_MINUTES) {
    return { unit: "hours", count: abs / MINUTES_PER_HOUR };
  }
  if (abs % MINUTES_PER_DAY === 0) return { unit: "days", count: abs / MINUTES_PER_DAY };
  return { unit: "minutes", count: abs };
}

export function formatPolicyTiming(
  policy: AdminReminderPolicyView,
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "adminOps");
  const minutes = policy.offsetMinutes;
  if (minutes === 0) return t("reminders.timing.atDeadline");

  const { unit, count } = timingAmount(Math.abs(minutes));
  return t(TIMING_KEYS[unit][minutes < 0 ? "before" : "after"], { count });
}

export function formatValidityWindow(
  policy: AdminReminderPolicyView,
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "adminOps");
  const from = toIsoDateString(policy.validFrom);
  if (policy.validUntil === null) {
    return t("reminders.validity.noEndDate", { from });
  }
  const until = toIsoDateString(policy.validUntil);
  return t("reminders.validity.range", { from, until });
}

interface NextSendDateOptions {
  readonly timeZone: string;
  readonly locale?: AppLocale | undefined;
}

// Earliest future active fire; pure (caller passes `now`). null → no upcoming.
export function nextSendDate(
  rules: readonly AdminReminderView[],
  now: Date,
  { timeZone, locale = "en" }: NextSendDateOptions,
): string | null {
  const upcoming = rules
    .filter((rule) => rule.active && rule.fireAt.getTime() > now.getTime())
    .sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
  const next = upcoming.at(0);
  if (!next) return null;
  return formatOrganizationMoment(next.fireAt, timeZone, locale);
}

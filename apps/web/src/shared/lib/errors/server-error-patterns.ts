import type { ServerErrorKey, ServerErrorTranslator } from "./server-error-catalog";

interface ServerMessagePattern {
  readonly pattern: RegExp;
  readonly key: ServerErrorKey;
  readonly values?: (match: RegExpExecArray) => Record<string, string>;
}

function shortDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(iso);
  return match ? `${match[3] ?? ""}.${match[2] ?? ""}` : iso;
}

function dateRange(start: string, end: string): string {
  const startYear = /^(\d{4})-/u.exec(start)?.[1];
  const endYear = /^(\d{4})-/u.exec(end)?.[1];
  if (startYear !== undefined && startYear === endYear) {
    return `${shortDate(start)}–${shortDate(end)}`;
  }
  return `${shortDate(start)}.${startYear ?? ""}–${shortDate(end)}.${endYear ?? ""}`;
}

const NOT_FOUND_ENTITIES =
  "Report|Period|User|Head user|Project|Product|Project activity|Lead|Reporting group|" +
  "Stage assignment|Reminder policy|Reminder rule|Reminder execution|Archive report|" +
  "PDF export job|Report section|Source section|Target section|Section";

const SERVER_MESSAGE_PATTERNS: readonly ServerMessagePattern[] = [
  {
    pattern:
      /^A period already exists for these dates: (\d{4}-\d{2}-\d{2})…(\d{4}-\d{2}-\d{2})\.$/u,
    key: "periodOverlapDates",
    values: (match) => ({ dates: dateRange(match[1] ?? "", match[2] ?? "") }),
  },
  {
    pattern: /^Reopen window expired \((\d+)h after publication\)\.$/u,
    key: "reopenExpired",
    values: (match) => ({ hours: match[1] ?? "" }),
  },
  {
    pattern: /^A reporting group is required for a (\S+) user; assign one before login\.$/u,
    key: "reportingGroupRequired",
  },
  {
    pattern: /^No section found for user in report (.+)\.$/u,
    key: "noSectionInReport",
    values: (match) => ({ id: match[1] ?? "" }),
  },
  {
    pattern: /^Role required: (.+)$/u,
    key: "roleRequired",
    values: (match) => ({ roles: match[1] ?? "" }),
  },
  {
    pattern: /^The referenced (.+) does not exist\.$/u,
    key: "notFound",
  },
  {
    pattern:
      /^Stage "(.+?)" is not one you own on (.+?)\. Contact an admin to change your stage assignments\.$/u,
    key: "sectionStageNotOwnedProduct",
    values: (match) => ({ stage: match[1] ?? "", product: match[2] ?? "" }),
  },
  {
    pattern:
      /^Stage "(.+?)" is not one you own\. Contact an admin to change your stage assignments\.$/u,
    key: "sectionStageNotOwned",
    values: (match) => ({ stage: match[1] ?? "" }),
  },
  {
    pattern: /^Project (.+) must have a traffic light status\.$/u,
    key: "trafficLightProject",
    values: (match) => ({ name: match[1] ?? "" }),
  },
  {
    pattern: /^Activity (.+) must have a traffic light status\.$/u,
    key: "trafficLightActivity",
    values: (match) => ({ name: match[1] ?? "" }),
  },
  {
    pattern: /^Stage (.+) of project (.+) must have a traffic light status\.$/u,
    key: "trafficLightStage",
    values: (match) => ({ stage: match[1] ?? "", project: match[2] ?? "" }),
  },
  {
    pattern: /^Project (.+) needs at least one Current Week item\.$/u,
    key: "currentItemProject",
    values: (match) => ({ name: match[1] ?? "" }),
  },
  {
    pattern:
      /^Product is already attached to (.+?)\. Detach it there before attaching it to another group\.$/u,
    key: "productAttached",
    values: (match) => ({ name: match[1] ?? "" }),
  },
  {
    pattern:
      /^Product is already attached to group (.+), but the group's row is missing\. Refresh and retry\.$/u,
    key: "recordChanged",
  },
  {
    pattern: /^Product is already attached to (.+?)\.$/u,
    key: "productAttachedShort",
    values: (match) => ({ name: match[1] ?? "" }),
  },
  {
    pattern:
      /^Period (.+) can no longer be archived — it was already archived or reopened by a concurrent action\.$/u,
    key: "periodChanged",
  },
  {
    pattern: /^periodEnd \((.+)\) is before periodStart \((.+)\)\.$/u,
    key: "periodInverted",
    values: (match) => ({ end: match[1] ?? "", start: match[2] ?? "" }),
  },
  {
    pattern: /^Encrypted credential .+ is invalid$/u,
    key: "aiCredentialInvalid",
  },
  {
    pattern: /^User is retained by published report .+; deactivate the user instead\.$/u,
    key: "adminUserRetained",
  },
  {
    pattern: /^User .+ must have the head or admin role to head a reporting group\.$/u,
    key: "adminUserHeadRole",
  },
  {
    pattern: /^User .+ (?:has activity assignment|owns project|heads reporting group) .+$/u,
    key: "adminUserAssignment",
  },
  {
    pattern: /^Project .+ changed ownership concurrently\. Refresh and retry\.$/u,
    key: "recordChanged",
  },
  {
    pattern:
      /^Project .+ (?:is owned by another reporting group|lead and product group ownership do not match|must be owned by an active lead user)\.$/u,
    key: "adminUserAssignment",
  },
  {
    pattern: /^Head user .+ must belong to reporting group .+\.$/u,
    key: "adminUserAssignment",
  },
  {
    pattern: /^Reminder rule .+ has no report period\.$/u,
    key: "reminderNeedsRule",
  },
  {
    pattern: /^PDF export requires a publication timestamp for report .+\.$/u,
    key: "pdfNeedsPublished",
  },
  // A snapshot restore refusal names the row it collided with; it must win over
  // the dispatch phrase below, which shares the reminder prefix.
  {
    pattern: /^Snapshot (?:group|final graph|project) .+\.$/u,
    key: "snapshotRestoreConflict",
  },
  {
    pattern:
      /^Reminder (?:execution|rule) .+ (?:has divergent|has conflicting|has forbidden|conflicts with|changed during recovery|changed policy ownership|cannot change delivery identity)/u,
    key: "snapshotRestoreConflict",
  },
  {
    pattern: /^PDF export completion requires .+\.$/u,
    key: "pdfUnavailable",
  },
  // A missing rule or execution is missing data, not a dispatch that is down.
  {
    pattern: new RegExp(
      `^(?:${NOT_FOUND_ENTITIES}) .+ (?:was not found|not found)(?:\\.|\\. Refresh and retry\\.)?$`,
      "u",
    ),
    key: "notFound",
  },
  {
    pattern: /^(?:Reminder rule|Reminder execution) .+/u,
    key: "reminderUnavailable",
  },
];

function patternTranslation(
  entry: ServerMessagePattern,
  match: RegExpExecArray,
  t: ServerErrorTranslator,
): string {
  return entry.values ? t(entry.key, entry.values(match)) : t(entry.key);
}

export function translateServerMessagePattern(
  message: string,
  t: ServerErrorTranslator,
): string | null {
  for (const entry of SERVER_MESSAGE_PATTERNS) {
    const match = entry.pattern.exec(message);
    if (match !== null) return patternTranslation(entry, match, t);
  }
  return null;
}

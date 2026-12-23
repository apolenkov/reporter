import type { AdminActionLogEvent } from "@weeklyreport/shared";

import type { AdminUserView } from "../../model/admin-types/admin-types";

export interface ActionLogPage {
  readonly items: readonly AdminActionLogEvent[];
  readonly nextCursor: string | null;
}

export interface ActionLogInput {
  readonly limit: number;
  readonly cursor?: string | undefined;
  readonly query?: string | undefined;
  readonly procedureCodes?: readonly string[] | undefined;
  readonly failedOnly?: boolean | undefined;
  readonly direction: "forward";
}

export type UserOption = readonly Pick<AdminUserView, "id" | "name">[];

export function event(
  id: string,
  userId: string,
  options: { readonly failed?: boolean; readonly procedure?: string } = {},
): AdminActionLogEvent {
  const common = {
    id,
    createdAt: "2026-08-14T10:15:30.000Z",
    userId,
    role: "admin" as const,
    procedure: options.procedure ?? "admin.saveUser",
    targetId: `${id}-target`,
    ip: "127.0.0.1",
    correlationId: `${id}-request`,
    durationMs: 18,
  };
  return options.failed
    ? { ...common, status: "fail", reason: "BAD_REQUEST" }
    : { ...common, status: "success", reason: null };
}

export function filterEvents(
  rows: readonly AdminActionLogEvent[],
  input: ActionLogInput,
  users: UserOption = [],
): ActionLogPage {
  const needle = input.query?.trim().toLowerCase();
  const matchedUserIds =
    needle === undefined || needle === ""
      ? []
      : users.filter((user) => user.name.toLowerCase().includes(needle)).map((user) => user.id);
  const items = rows.filter((row) => {
    const matchesFailure = !input.failedOnly || row.status === "fail";
    const matchesQuery =
      needle === undefined ||
      needle === "" ||
      [row.procedure, row.userId, row.correlationId].some((value) =>
        value.toLowerCase().includes(needle),
      ) ||
      (input.procedureCodes?.includes(row.procedure) ?? false) ||
      matchedUserIds.includes(row.userId);
    return matchesFailure && matchesQuery;
  });
  return { items, nextCursor: null };
}

// Rows are told apart by their actor, so the directory names each one after its id.
export const ACTORS: UserOption = [
  "first-user",
  "second-user",
  "matching-user-1",
  "matching-user-2",
  "next-page-user",
].map((id) => ({ id, name: id }));

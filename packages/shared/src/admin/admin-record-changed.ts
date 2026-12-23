/**
 * Stable server message for a rejected admin edit, archive, or restore whose
 * expected version no longer matches the stored row. Clients match this exact
 * value to offer loading fresh data instead of showing a generic failure.
 */
export const ADMIN_RECORD_CHANGED_MESSAGE =
  "This record was changed by another administrator. Load the latest data and try again.";

/**
 * Next optimistic-lock token: strictly after the matched version even when two
 * saves land in the same millisecond.
 */
export function nextUpdatedAt(expected: Date, nowMs: number = Date.now()): Date {
  return new Date(Math.max(nowMs, expected.getTime() + 1));
}

import { type SessionEnds, sessionEndsSchema } from "./renewal-request";

const SHARED_NAME = "weeklyreport:session-renewal";

/** The other open tabs of the same browser: they share one cookie, so one renewal serves all. */
export interface RenewalTabs {
  readonly runAlone: (task: () => Promise<void>) => Promise<void>;
  readonly announce: (ends: SessionEnds) => void;
  readonly close: () => void;
}

/**
 * Runs what changes the shared cookie one at a time in all tabs. Browsers offer locks
 * on secure pages only, whatever the DOM types promise; without them the tab works alone.
 */
export const runAloneAmongTabs = async <T>(task: () => Promise<T>): Promise<T> =>
  "locks" in navigator ? await navigator.locks.request(SHARED_NAME, task) : await task();

/** Without locks or channels in the browser the tab simply works alone. */
export function joinRenewalTabs(onRenewedElsewhere: (ends: SessionEnds) => void): RenewalTabs {
  const channel =
    typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SHARED_NAME);
  const receive = ({ data }: MessageEvent<unknown>) => {
    const ends = sessionEndsSchema.safeParse(data);
    if (ends.success) onRenewedElsewhere(ends.data);
  };
  channel?.addEventListener("message", receive);

  return {
    runAlone: runAloneAmongTabs,
    announce: (ends) => channel?.postMessage(ends),
    close: () => channel?.close(),
  };
}

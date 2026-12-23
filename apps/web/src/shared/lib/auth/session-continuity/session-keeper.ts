import { MS_PER_MINUTE } from "@weeklyreport/shared";
import { isOnNotice } from "@weeklyreport/ui/lib/notice";

import { isSessionTransitionActive } from "../session-transition";
import { type RenewalOutcome, requestRenewal, type SessionEnds } from "./renewal-request";
import { joinRenewalTabs, type RenewalTabs } from "./renewal-tabs";

const RENEWAL_PAUSE_MINUTES = 10;
const WARNING_MINUTES = 5;
const RENEWAL_PAUSE_MS = RENEWAL_PAUSE_MINUTES * MS_PER_MINUTE;
// The short pause: while the end is unknown, so no warning can be planned, and under the warning,
// where the next ten-minute turn would come after the end.
const RETRY_PAUSE_MS = MS_PER_MINUTE;
const WARNING_MS = WARNING_MINUTES * MS_PER_MINUTE;

// Typing, pressing and scrolling; a scroll event alone may come from the page itself.
const ACTIVITY_EVENTS = ["keydown", "pointerdown", "wheel", "touchmove"] as const;
const LISTENER_OPTIONS = { capture: true, passive: true } as const;

export interface SessionEndWarning {
  /** The real time, not the one of this browser's clock: the person reads it. */
  readonly endsAt: number;
  /** Continues the session; null when the sign-in itself ends and only a new one helps. */
  readonly renew: (() => Promise<void>) | null;
}

/** One timer that is set again instead of being doubled. */
interface Alarm {
  readonly isSet: () => boolean;
  readonly set: (pauseMs: number, ring: () => void) => void;
  readonly clear: () => void;
}

function createAlarm(): Alarm {
  const state: { timer?: ReturnType<typeof setTimeout> } = {};
  const clear = () => {
    clearTimeout(state.timer);
    delete state.timer;
  };
  return {
    isSet: () => state.timer !== undefined,
    set: (pauseMs, ring) => {
      clear();
      const run = () => {
        delete state.timer;
        ring();
      };
      state.timer = setTimeout(run, Math.max(0, pauseMs));
    },
    clear,
  };
}

interface KeeperState {
  ends: SessionEnds | null;
  lastAttemptAt: number;
  /** The renewal under way; a second request joins it. */
  pending: Promise<void> | null;
  /** The next renewal: asked for by the person's activity or a repeat after a failure. */
  readonly planned: Alarm;
  readonly warning: Alarm;
  /** A renewal nobody asked for waits until somebody looks at the page. */
  unseen: boolean;
  /** The server refused this sign-in: only the person may ask again. */
  refused: boolean;
  stopped: boolean;
}

const createState = (): KeeperState => ({
  ends: null,
  lastAttemptAt: 0,
  pending: null,
  planned: createAlarm(),
  warning: createAlarm(),
  unseen: false,
  refused: false,
  stopped: false,
});

const untilRenewal = ({ lastAttemptAt }: KeeperState, pauseMs: number): number =>
  lastAttemptAt + pauseMs - Date.now();

const renewalPause = ({ ends }: KeeperState): number =>
  ends !== null && ends.sessionEndsAt - Date.now() <= WARNING_MS
    ? RETRY_PAUSE_MS
    : RENEWAL_PAUSE_MS;

// A dialog keeps the keyboard away from the button of the warning: work done before the
// warning must not wait for its ten-minute turn.
function hastenPlannedRenewal(state: KeeperState, renewNow: () => void): void {
  if (!state.planned.isSet()) return;
  state.planned.set(untilRenewal(state, RETRY_PAUSE_MS), renewNow);
}

const canBeProlonged = ({ sessionEndsAt, signInEndsAt }: SessionEnds): boolean =>
  sessionEndsAt < signInEndsAt;

const realEnd = ({ sessionEndsAt, clockLead }: SessionEnds): number => sessionEndsAt - clockLead;

const isRenewalPointless = ({ refused, ends }: KeeperState): boolean =>
  refused || (ends !== null && !canBeProlonged(ends));

/** Calls back on every sign of work; returns the function that stops it. */
function listenForActivity(onActivity: () => void): () => void {
  const listener = (event: Event) => {
    // The button of the warning renews by itself, on the click and not on the press.
    if (!isOnNotice(event)) onActivity();
  };
  for (const type of ACTIVITY_EVENTS) window.addEventListener(type, listener, LISTENER_OPTIONS);
  return () => {
    for (const type of ACTIVITY_EVENTS) {
      window.removeEventListener(type, listener, LISTENER_OPTIONS);
    }
  };
}

interface Keeper {
  readonly state: KeeperState;
  readonly tabs: RenewalTabs;
  readonly onWarning: (warning: SessionEndWarning | null) => void;
  readonly renew: () => Promise<void>;
}

function planWarning({ state, onWarning, renew }: Keeper): void {
  const { ends } = state;
  if (ends === null) return;
  state.warning.set(ends.sessionEndsAt - WARNING_MS - Date.now(), () => {
    const prolongable = canBeProlonged(ends);
    if (prolongable) hastenPlannedRenewal(state, () => void renew());
    onWarning({ endsAt: realEnd(ends), renew: prolongable ? renew : null });
  });
}

function acceptEnds(keeper: Keeper, ends: SessionEnds): void {
  const { state } = keeper;
  if (state.stopped) return;
  state.planned.clear();
  state.ends = ends;
  state.lastAttemptAt = Date.now();
  state.unseen = false;
  state.refused = false;
  keeper.onWarning(null);
  planWarning(keeper);
}

function renewWhenSeen(keeper: Keeper): void {
  const { state } = keeper;
  state.unseen = document.visibilityState === "hidden";
  if (!state.unseen) void keeper.renew();
}

// Also replaces the later renewal that activity during the failed request has planned.
function planRetry(keeper: Keeper): void {
  const { state } = keeper;
  state.planned.set(untilRenewal(state, RETRY_PAUSE_MS), () => {
    renewWhenSeen(keeper);
  });
}

function learnEnds(keeper: Keeper, ends: SessionEnds | undefined): void {
  const { state } = keeper;
  if (state.stopped) return;
  if (ends === undefined) {
    planRetry(keeper);
    return;
  }
  state.ends = ends;
  // Activity during the failed request may have planned a renewal that cannot move the end.
  if (isRenewalPointless(state)) state.planned.clear();
  planWarning(keeper);
}

function shareRenewal(keeper: Keeper, ends: SessionEnds): void {
  acceptEnds(keeper, ends);
  if (!keeper.state.stopped) keeper.tabs.announce(ends);
}

function applyOutcome(keeper: Keeper, outcome: RenewalOutcome): void {
  const { state } = keeper;
  if (outcome.status === "renewed") shareRenewal(keeper, outcome.ends);
  if (outcome.status === "ended") {
    state.refused = true;
    // Activity during the refused request may have planned another turn.
    state.planned.clear();
  }
  if (outcome.status === "failed" && state.ends === null) learnEnds(keeper, outcome.ends);
}

async function attemptRenewal(keeper: Keeper, endsBefore: SessionEnds | null): Promise<void> {
  const { state } = keeper;
  // Another tab may have renewed while this one waited for its turn.
  const needless = state.stopped || state.ends !== endsBefore || isSessionTransitionActive();
  if (needless) return;
  applyOutcome(keeper, await requestRenewal());
}

function renewSession(keeper: Keeper): Promise<void> {
  const { state, tabs } = keeper;
  state.lastAttemptAt = Date.now();
  const { ends } = state;
  state.pending ??= tabs
    .runAlone(() => attemptRenewal(keeper, ends))
    .catch(() => undefined)
    .finally(() => {
      state.pending = null;
    });
  return state.pending;
}

/** Plans renewals by activity and visibility; returns the function that stops watching. */
function watchPage(keeper: Keeper): () => void {
  const { state, renew } = keeper;
  const stopListening = listenForActivity(() => {
    if (isRenewalPointless(state) || state.planned.isSet()) return;
    state.planned.set(untilRenewal(state, renewalPause(state)), () => void renew());
  });
  const onVisibility = () => {
    // Timers stand still while the computer sleeps.
    planWarning(keeper);
    if (state.unseen) renewWhenSeen(keeper);
  };
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    stopListening();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/**
 * Prolongs the session while the person works: when the page is first seen, then at most
 * once per pause and only after some activity. Warns shortly before the end, and from then
 * on the pause is short.
 * Returns the function that stops it.
 */
export function keepSession(onWarning: (warning: SessionEndWarning | null) => void): () => void {
  const state = createState();
  const tabs = joinRenewalTabs((ends) => {
    acceptEnds(keeper, ends);
  });
  const keeper: Keeper = { state, tabs, onWarning, renew: () => renewSession(keeper) };
  const stopWatching = watchPage(keeper);
  renewWhenSeen(keeper);

  return () => {
    state.stopped = true;
    state.planned.clear();
    state.warning.clear();
    stopWatching();
    tabs.close();
  };
}

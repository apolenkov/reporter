import { vi } from "vitest";

import { type RenewalOutcome, requestRenewal, type SessionEnds } from "./renewal-request";

const MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOUR = MINUTES_PER_HOUR * MINUTE;
const SIGN_IN_HOURS = 10;

export const renewalRequest = vi.mocked(requestRenewal);

export function endsIn(
  sessionMinutes: number,
  signInMinutes = SIGN_IN_HOURS * MINUTES_PER_HOUR,
): SessionEnds {
  return {
    sessionEndsAt: Date.now() + sessionMinutes * MINUTE,
    signInEndsAt: Date.now() + signInMinutes * MINUTE,
    clockLead: 0,
  };
}

export const renewed = (ends: SessionEnds): RenewalOutcome => ({ status: "renewed", ends });

/**
 * Answers as the server does for a sign-in made now: an hour each time, never past the end of
 * the sign-in. The page takes that end from the answer; a long one leaves room to prolong.
 */
export function answerLikeTheServer(signInHours = SIGN_IN_HOURS): void {
  const signInEndsAt = Date.now() + signInHours * HOUR;
  renewalRequest.mockImplementation(() =>
    Promise.resolve(
      renewed({
        sessionEndsAt: Math.min(Date.now() + HOUR, signInEndsAt),
        signInEndsAt,
        clockLead: 0,
      }),
    ),
  );
}

/** Fake time also moves on through the promises between two timers. */
export const passMinutes = (minutes: number): Promise<unknown> =>
  vi.advanceTimersByTimeAsync(minutes * MINUTE);

export const act = (type = "keydown"): boolean => window.dispatchEvent(new Event(type));

type Listener = (event: MessageEvent<unknown>) => void;

interface FakeChannel {
  readonly addEventListener: (type: string, listener: Listener) => void;
  readonly postMessage: (data: unknown) => void;
  readonly receive: (data: unknown) => void;
  readonly close: () => void;
}

function shareChannel(): void {
  const channels = new Set<FakeChannel>();
  // Returns its own object, so `new BroadcastChannel(name)` yields it.
  function openFakeChannel(): FakeChannel {
    const listeners = new Set<Listener>();
    const channel: FakeChannel = {
      // Callback signature is fixed by the faked API; only the second argument is used.
      addEventListener: (_type, listener) => {
        listeners.add(listener);
      },
      postMessage: (data) => {
        for (const other of channels) if (other !== channel) other.receive(data);
      },
      receive: (data) => {
        for (const listener of listeners) listener(new MessageEvent("message", { data }));
      },
      close: () => {
        channels.delete(channel);
      },
    };
    channels.add(channel);
    return channel;
  }
  vi.stubGlobal("BroadcastChannel", openFakeChannel);
}

function shareLock(): void {
  const queue = { last: Promise.resolve() };
  // Callback signature is fixed by the faked API; only the second argument is used.
  const request = (_name: string, task: () => Promise<void>) => {
    const turn = queue.last.then(task);
    queue.last = turn.catch(() => undefined);
    return turn;
  };
  Object.defineProperty(navigator, "locks", { configurable: true, value: { request } });
}

/** A lock and a channel shared by every "tab" of one test. */
export function shareTabs(): void {
  shareChannel();
  shareLock();
}

/** A browser that offers neither locks nor channels. */
export function forgetTabs(): void {
  vi.stubGlobal("BroadcastChannel", undefined);
  Reflect.deleteProperty(navigator, "locks");
}

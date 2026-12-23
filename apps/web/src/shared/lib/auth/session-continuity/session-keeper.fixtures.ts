import { vi } from "vitest";

import { type RenewalOutcome, requestRenewal, type SessionEnds } from "./renewal-request";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const renewalRequest = vi.mocked(requestRenewal);

export function endsIn(sessionMinutes: number, signInMinutes = 10 * 60): SessionEnds {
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
export function answerLikeTheServer(signInHours = 10): void {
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

/** A lock and a channel shared by every "tab" of one test. */
export function shareTabs(): void {
  const channels = new Set<FakeChannel>();
  class FakeChannel {
    private readonly listeners = new Set<Listener>();

    constructor() {
      channels.add(this);
    }

    addEventListener(_type: string, listener: Listener): void {
      this.listeners.add(listener);
    }

    postMessage(data: unknown): void {
      for (const channel of channels) if (channel !== this) channel.receive(data);
    }

    receive(data: unknown): void {
      for (const listener of this.listeners) listener(new MessageEvent("message", { data }));
    }

    close(): void {
      channels.delete(this);
    }
  }
  vi.stubGlobal("BroadcastChannel", FakeChannel);

  const queue = { last: Promise.resolve() };
  const request = (_name: string, task: () => Promise<void>) => {
    const turn = queue.last.then(task);
    queue.last = turn.catch(() => undefined);
    return turn;
  };
  Object.defineProperty(navigator, "locks", { configurable: true, value: { request } });
}

/** A browser that offers neither locks nor channels. */
export function forgetTabs(): void {
  vi.stubGlobal("BroadcastChannel", undefined);
  Reflect.deleteProperty(navigator, "locks");
}

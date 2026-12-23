// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./renewal-request", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./renewal-request")>()),
  requestRenewal: vi.fn(),
}));

import { beginSessionTransition } from "../session-transition";
import { keepSession } from "./session-keeper";
import {
  act,
  answerLikeTheServer,
  endsIn,
  forgetTabs,
  passMinutes,
  renewalRequest,
  renewed,
  shareTabs,
} from "./session-keeper.fixtures";

const stops = new Set<() => void>();

function openTab() {
  const onWarning = vi.fn<Parameters<typeof keepSession>[0]>();
  const stop = keepSession(onWarning);
  stops.add(stop);
  return { onWarning, stop, shown: () => onWarning.mock.lastCall?.[0] ?? null };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-04T09:00:00Z"));
  forgetTabs();
  answerLikeTheServer();
});

afterEach(() => {
  for (const stop of stops) stop();
  stops.clear();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "locks");
  vi.useRealTimers();
});

describe("renewing while the person works", () => {
  it("renews at once when a page opens and then leaves an idle person alone", async () => {
    openTab();
    await passMinutes(0);
    expect(renewalRequest).toHaveBeenCalledOnce();

    await passMinutes(54);
    expect(renewalRequest).toHaveBeenCalledOnce();
  });

  it.each(["keydown", "pointerdown", "wheel", "touchmove"])(
    "renews once after ten minutes when there was a %s",
    async (type) => {
      openTab();
      await passMinutes(1);
      act(type);
      act(type);
      await passMinutes(8);
      expect(renewalRequest).toHaveBeenCalledOnce();

      await passMinutes(1);
      expect(renewalRequest).toHaveBeenCalledTimes(2);
      await passMinutes(30);
      expect(renewalRequest).toHaveBeenCalledTimes(2);
    },
  );

  it("renews at once on the first activity after a long pause", async () => {
    openTab();
    await passMinutes(40);
    act();
    await passMinutes(0);

    expect(renewalRequest).toHaveBeenCalledTimes(2);
  });

  it("does not count the page's own scrolling as work", async () => {
    openTab();
    await passMinutes(1);
    act("scroll");
    await passMinutes(20);

    expect(renewalRequest).toHaveBeenCalledOnce();
  });

  it("stops asking once the session lasts to the end of the sign-in", async () => {
    renewalRequest.mockResolvedValue(renewed(endsIn(30, 30)));
    openTab();
    await passMinutes(11);
    act();
    await passMinutes(10);

    expect(renewalRequest).toHaveBeenCalledOnce();
  });

  it("tries again after a failure, but not sooner than in ten minutes", async () => {
    openTab();
    await passMinutes(1);
    renewalRequest.mockResolvedValueOnce({ status: "failed" });
    act();
    await passMinutes(9);
    expect(renewalRequest).toHaveBeenCalledTimes(2);

    act();
    await passMinutes(9);
    expect(renewalRequest).toHaveBeenCalledTimes(2);
    await passMinutes(1);
    expect(renewalRequest).toHaveBeenCalledTimes(3);
  });

  it("asks every minute, also without activity, until it knows when the session ends", async () => {
    renewalRequest.mockResolvedValueOnce({ status: "failed" });
    renewalRequest.mockResolvedValueOnce({ status: "failed" });
    const tab = openTab();
    await passMinutes(2);
    expect(renewalRequest).toHaveBeenCalledTimes(3);

    await passMinutes(55);
    expect(renewalRequest).toHaveBeenCalledTimes(3);
    expect(tab.shown()?.endsAt).toBe(Date.parse("2026-03-04T10:02:00Z"));
  });

  it("does not count a press on the message as work", async () => {
    document.body.innerHTML = '<div data-notice=""><button type="button">Continue</button></div>';
    openTab();
    await passMinutes(20);
    const press = new Event("pointerdown", { bubbles: true });
    document.querySelector("button")?.dispatchEvent(press);
    await passMinutes(0);
    document.body.replaceChildren();

    expect(renewalRequest).toHaveBeenCalledOnce();
  });

  it("does not ask again by itself after the server has refused", async () => {
    renewalRequest.mockResolvedValue({ status: "ended" });
    openTab();
    await passMinutes(1);
    act();
    await passMinutes(30);

    expect(renewalRequest).toHaveBeenCalledOnce();
  });

  it("does not renew while the person is signing out", async () => {
    const transition = beginSessionTransition();
    openTab();
    await passMinutes(0);
    transition?.finish();

    expect(renewalRequest).not.toHaveBeenCalled();
  });

  it("falls silent when it is stopped", async () => {
    const tab = openTab();
    await passMinutes(1);
    act();
    tab.stop();
    tab.onWarning.mockClear();
    act();
    await passMinutes(60);

    expect(renewalRequest).toHaveBeenCalledOnce();
    expect(tab.onWarning).not.toHaveBeenCalled();
  });
});

describe("the warning before the end", () => {
  it("comes five minutes before the session ends and leaves after a renewal", async () => {
    const tab = openTab();
    await passMinutes(54);
    expect(tab.shown()).toBeNull();

    await passMinutes(1);
    expect(tab.shown()?.endsAt).toBe(Date.parse("2026-03-04T10:00:00Z"));

    await tab.shown()?.renew?.();
    expect(renewalRequest).toHaveBeenCalledTimes(2);
    expect(tab.shown()).toBeNull();

    await passMinutes(55);
    expect(tab.shown()?.endsAt).toBe(Date.parse("2026-03-04T10:55:00Z"));
  });

  it.each(["ended", "failed"] as const)("stays when the renewal has %s", async (status) => {
    const tab = openTab();
    await passMinutes(55);
    renewalRequest.mockResolvedValue({ status });

    await tab.shown()?.renew?.();

    expect(tab.shown()).not.toBeNull();
  });

  it("comes in time when the renewal fails but the server names the end", async () => {
    renewalRequest.mockResolvedValue({ status: "failed", ends: endsIn(30) });
    const tab = openTab();
    await passMinutes(24);
    expect(tab.shown()).toBeNull();

    await passMinutes(1);
    expect(tab.shown()?.endsAt).toBe(Date.parse("2026-03-04T09:30:00Z"));
    expect(tab.shown()?.renew).not.toBeNull();
  });

  it("asks once and only warns when the sign-in is as short as the session", async () => {
    answerLikeTheServer(1);
    const tab = openTab();
    for (const minutes of [11, 20, 23]) {
      await passMinutes(minutes);
      act();
      document.dispatchEvent(new Event("visibilitychange"));
    }
    expect(tab.shown()).toBeNull();

    await passMinutes(1);
    const warning = { endsAt: Date.parse("2026-03-04T10:00:00Z"), renew: null };
    expect(tab.shown()).toEqual(warning);

    act();
    await passMinutes(20);
    expect(tab.shown()).toEqual(warning);
    expect(renewalRequest).toHaveBeenCalledOnce();
  });

  it("offers no renewal when the sign-in is ending", async () => {
    renewalRequest.mockResolvedValue(renewed(endsIn(30, 30)));
    const tab = openTab();
    await passMinutes(25);

    expect(tab.shown()).toEqual({ endsAt: Date.parse("2026-03-04T09:30:00Z"), renew: null });
  });

  it("names the real end on a computer whose clock runs ahead", async () => {
    const ends = { ...endsIn(30, 30), clockLead: 10 * 60_000 };
    renewalRequest.mockResolvedValue(renewed(ends));
    const tab = openTab();
    await passMinutes(24);
    expect(tab.shown()).toBeNull();

    await passMinutes(1);
    expect(tab.shown()?.endsAt).toBe(Date.parse("2026-03-04T09:20:00Z"));
  });

  it("comes at once when less than five minutes are left", async () => {
    renewalRequest.mockResolvedValue(renewed(endsIn(3, 3)));
    const tab = openTab();
    await passMinutes(0);

    expect(tab.shown()?.renew).toBeNull();
  });

  it("comes when the computer wakes up, not five minutes later", async () => {
    const tab = openTab();
    await passMinutes(0);
    // Sleep moves the clock and leaves the timers behind.
    vi.setSystemTime(new Date("2026-03-04T09:56:00Z"));
    document.dispatchEvent(new Event("visibilitychange"));
    await passMinutes(0);

    expect(tab.shown()).not.toBeNull();
  });
});

describe("several tabs", () => {
  it("sends one renewal for two tabs that open together", async () => {
    shareTabs();
    const [first, second] = [openTab(), openTab()];
    await passMinutes(0);
    expect(renewalRequest).toHaveBeenCalledOnce();

    await passMinutes(55);
    expect(first.shown()).not.toBeNull();
    expect(second.shown()).not.toBeNull();
  });

  it("sends one renewal when both saw activity", async () => {
    shareTabs();
    openTab();
    openTab();
    await passMinutes(1);
    act();
    await passMinutes(20);

    expect(renewalRequest).toHaveBeenCalledTimes(2);
  });

  it("removes the warning in both tabs after a renewal in one", async () => {
    shareTabs();
    const [first, second] = [openTab(), openTab()];
    await passMinutes(55);

    await first.shown()?.renew?.();

    expect(first.shown()).toBeNull();
    expect(second.shown()).toBeNull();
  });

  it("lets each tab renew for itself when the browser cannot connect them", async () => {
    openTab();
    openTab();
    await passMinutes(0);

    expect(renewalRequest).toHaveBeenCalledTimes(2);
  });
});

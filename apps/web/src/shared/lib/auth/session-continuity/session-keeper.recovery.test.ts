// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";

vi.mock("./renewal-request", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./renewal-request")>()),
  requestRenewal: vi.fn(),
}));

import type { RenewalOutcome } from "./renewal-request";
import { keepSession } from "./session-keeper";
import {
  act,
  answerLikeTheServer,
  endsIn,
  forgetTabs,
  passMinutes,
  renewalRequest,
  renewed,
} from "./session-keeper.fixtures";

function openTab() {
  const onWarning = vi.fn<Parameters<typeof keepSession>[0]>();
  onTestFinished(keepSession(onWarning));
  return { shown: () => onWarning.mock.lastCall?.[0] ?? null };
}

const show = (state: DocumentVisibilityState) =>
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);

function look(state: DocumentVisibilityState): void {
  show(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-04T09:00:00Z"));
  forgetTabs();
  answerLikeTheServer();
  show("visible");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("waits to renew in a background tab until somebody looks at it", async () => {
  show("hidden");
  openTab();
  await passMinutes(30);
  expect(renewalRequest).not.toHaveBeenCalled();

  look("visible");
  await passMinutes(0);
  expect(renewalRequest).toHaveBeenCalledOnce();

  look("hidden");
  look("visible");
  await passMinutes(0);
  expect(renewalRequest).toHaveBeenCalledOnce();
});

it("does not repeat a failed first renewal while nobody looks", async () => {
  renewalRequest.mockResolvedValueOnce({ status: "failed" });
  openTab();
  await passMinutes(0);
  look("hidden");
  await passMinutes(30);
  expect(renewalRequest).toHaveBeenCalledOnce();

  look("visible");
  await passMinutes(0);
  expect(renewalRequest).toHaveBeenCalledTimes(2);
});

it("still renews for work done just before the tab was left", async () => {
  openTab();
  await passMinutes(1);
  act();
  look("hidden");
  await passMinutes(9);

  expect(renewalRequest).toHaveBeenCalledTimes(2);
});

it("repeats in a minute when the person worked during the failed first renewal", async () => {
  const first = Promise.withResolvers<RenewalOutcome>();
  renewalRequest.mockReturnValueOnce(first.promise);
  renewalRequest.mockResolvedValueOnce(renewed(endsIn(8)));
  const tab = openTab();
  await passMinutes(0);
  act();
  first.resolve({ status: "failed" });
  await passMinutes(1);
  expect(renewalRequest).toHaveBeenCalledTimes(2);

  await passMinutes(3);
  expect(tab.shown()).not.toBeNull();
});

it("stops the minute repeats once a failure names the end", async () => {
  renewalRequest.mockResolvedValue({ status: "failed", ends: endsIn(30) });
  openTab();
  await passMinutes(20);

  expect(renewalRequest).toHaveBeenCalledOnce();
});

it("offers no renewal when a failure names an end that is also the end of the sign-in", async () => {
  renewalRequest.mockResolvedValue({ status: "failed", ends: endsIn(30, 30) });
  const tab = openTab();
  await passMinutes(25);

  expect(tab.shown()?.renew).toBeNull();
});

it("drops the turn planned during a failed renewal that names the end of the sign-in", async () => {
  const first = Promise.withResolvers<RenewalOutcome>();
  renewalRequest.mockReturnValueOnce(first.promise);
  openTab();
  await passMinutes(0);
  act();
  first.resolve({ status: "failed", ends: endsIn(30, 30) });
  await passMinutes(20);

  expect(renewalRequest).toHaveBeenCalledOnce();
});

/** A renewal that failed six minutes before the end of the session. */
async function failSixMinutesAhead() {
  renewalRequest.mockResolvedValueOnce(renewed(endsIn(16)));
  renewalRequest.mockResolvedValueOnce({ status: "failed" });
  const tab = openTab();
  await passMinutes(10);
  act();
  await passMinutes(0);
  expect(renewalRequest).toHaveBeenCalledTimes(2);
  return tab;
}

it("repeats at once for a person who types under the warning", async () => {
  const tab = await failSixMinutesAhead();
  await passMinutes(2);
  expect(tab.shown()).not.toBeNull();

  act();
  await passMinutes(1);
  expect(renewalRequest).toHaveBeenCalledTimes(3);
  expect(tab.shown()).toBeNull();
});

it("does not leave work done before the warning waiting for its ten-minute turn", async () => {
  const tab = await failSixMinutesAhead();
  act();
  await passMinutes(2);

  expect(renewalRequest).toHaveBeenCalledTimes(3);
  expect(tab.shown()).toBeNull();
});

it("asks at most once a minute under the warning", async () => {
  await failSixMinutesAhead();
  renewalRequest.mockResolvedValue({ status: "failed" });
  await passMinutes(2);
  act();
  await passMinutes(0);
  act();
  await passMinutes(0.5);
  expect(renewalRequest).toHaveBeenCalledTimes(3);

  await passMinutes(0.5);
  expect(renewalRequest).toHaveBeenCalledTimes(4);
});

it("does not ask again under the warning after a refusal", async () => {
  const second = Promise.withResolvers<RenewalOutcome>();
  renewalRequest.mockResolvedValueOnce(renewed(endsIn(16)));
  renewalRequest.mockReturnValueOnce(second.promise);
  openTab();
  await passMinutes(10);
  act();
  await passMinutes(0);
  act();
  second.resolve({ status: "ended" });
  // Past the ten-minute turn that activity during the refused request has planned.
  await passMinutes(15);

  expect(renewalRequest).toHaveBeenCalledTimes(2);
});

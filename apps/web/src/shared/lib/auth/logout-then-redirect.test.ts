// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { expect, it, onTestFinished, vi } from "vitest";

import { logoutThenRedirect } from "./logout-then-redirect";
import { runAloneAmongTabs } from "./session-continuity/renewal-tabs";
import { shareTabs } from "./session-continuity/session-keeper.fixtures";

it("signs out only after a renewal under way in another tab has answered", async () => {
  shareTabs();
  onTestFinished(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "locks");
  });
  const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 500 })));
  vi.stubGlobal("fetch", fetchMock);
  let answerRenewal: () => void = () => undefined;
  const renewal = runAloneAmongTabs(
    () =>
      new Promise<void>((resolve) => {
        answerRenewal = resolve;
      }),
  );
  const onStay = vi.fn();

  expect(logoutThenRedirect(new QueryClient(), "/", onStay)).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(fetchMock).not.toHaveBeenCalled();

  answerRenewal();
  await renewal;
  await vi.waitFor(() => {
    expect(onStay).toHaveBeenCalledOnce();
  });
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/auth/logout", {
    method: "POST",
    credentials: "include",
  });
});

// The accepted sign-out goes last: its page would be left, so its transition stays open.
it.each([
  [500, "1"],
  [200, null],
])(
  "forgets that somebody was signed in only after a sign-out answered %i",
  async (status, mark) => {
    onTestFinished(() => {
      vi.unstubAllGlobals();
      window.localStorage.clear();
    });
    const location = { href: "" };
    vi.stubGlobal("location", location);
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status })));
    window.localStorage.setItem("weeklyreport:signedIn", "1");
    const onStay = vi.fn();

    logoutThenRedirect(new QueryClient(), "/", onStay);

    await vi.waitFor(() => {
      expect(onStay.mock.calls.length + location.href.length).toBe(1);
    });
    expect(window.localStorage.getItem("weeklyreport:signedIn")).toBe(mark);
  },
);

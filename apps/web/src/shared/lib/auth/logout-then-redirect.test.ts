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
  await vi.waitFor(() => expect(onStay).toHaveBeenCalledOnce());
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/auth/logout", {
    method: "POST",
    credentials: "include",
  });
});

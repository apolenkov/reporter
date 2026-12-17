// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: () => (cookieValue.current === undefined ? undefined : { value: cookieValue.current }),
    }),
}));
vi.mock("next-intl/server", () => ({
  getRequestConfig: <Config>(createConfig: Config) => createConfig,
}));

import requestConfig from "../request";

// `requestLocale` represents the browser/Accept-Language hint; the app must
// ignore it and resolve only the explicit cookie.
const browserEnglish = { requestLocale: Promise.resolve("en-US") };

beforeEach(() => {
  cookieValue.current = undefined;
});

describe("i18n request config", () => {
  it("falls back to Russian when the cookie is missing or unknown", async () => {
    await expect(requestConfig(browserEnglish)).resolves.toMatchObject({ locale: "ru" });
    cookieValue.current = "de";
    await expect(requestConfig(browserEnglish)).resolves.toMatchObject({ locale: "ru" });
  });

  it("uses English only for an explicit NEXT_LOCALE=en cookie", async () => {
    cookieValue.current = "en";
    await expect(requestConfig(browserEnglish)).resolves.toMatchObject({ locale: "en" });
  });
});

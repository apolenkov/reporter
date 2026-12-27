// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import AuthErrorPage from "./page";

async function renderPage(reason?: string | string[]) {
  render(
    await AuthErrorPage({
      searchParams: Promise.resolve(reason === undefined ? {} : { reason }),
    }),
  );
}

describe("AuthErrorPage — query parameters", () => {
  it("uses the message selected by a scalar reason", async () => {
    await renderPage("session_expired");
    expect(screen.getByText("Your session has expired. Please sign in again.")).toBeInTheDocument();
  });

  it.each([
    ["account_not_ready", /ask an admin to check your group and email/i],
    ["invalid_assertion", /could not confirm your identity/i],
    ["sign_in_failed", /contact your administrator/i],
    ["too_many_attempts", /wait a minute, then sign in again/i],
    ["<b>text from the address</b>", /contact your administrator/i],
  ])("says what to do for the reason %s", async (reason, message) => {
    await renderPage(reason);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.queryByText(/text from the address/i)).not.toBeInTheDocument();
  });

  it.each([
    "session_expired",
    "account_not_ready",
    "invalid_assertion",
    "sign_in_failed",
    "too_many_attempts",
    "unauthorized",
  ])("shows only the public code %s next to the explanation", async (reason) => {
    await renderPage(reason);
    expect(screen.getByText(reason).tagName).toBe("CODE");
    expect(screen.getByText("Weekly Report")).toBeVisible();
    expect(screen.getByRole("main").querySelector(".pulse-bg")).toBeInTheDocument();
  });

  it("ignores repeated reason values", async () => {
    await renderPage(["session_expired", "unauthorized"]);
    // R76: the fallback must add a next step, not repeat the heading.
    expect(screen.getByText(/contact your administrator/i)).toBeInTheDocument();
    expect(screen.queryByText("An authentication error occurred.")).not.toBeInTheDocument();
  });

  it("keeps the fallback for a reason named like a built-in property", async () => {
    await renderPage("constructor");
    expect(screen.queryByRole("code")).toBeNull();
    expect(screen.getByText(/contact your administrator/i)).toBeInTheDocument();
  });

  it("uses the login page surface and leads back to sign-in (R78)", async () => {
    await renderPage();
    expect(screen.getByRole("link", { name: "Return to Login" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("main")).toHaveClass("bg-[var(--color-card)]");
  });

  it("renders Russian authentication error copy when the active locale is ru", async () => {
    render(
      <I18nProvider initialLocale="ru">
        {await AuthErrorPage({ searchParams: Promise.resolve({ reason: "session_expired" }) })}
      </I18nProvider>,
    );
    expect(screen.getByRole("heading", { name: "Ошибка входа" })).toBeInTheDocument();
    expect(screen.getByText("Срок действия сессии истёк. Войдите снова.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Вернуться ко\u00A0входу" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});

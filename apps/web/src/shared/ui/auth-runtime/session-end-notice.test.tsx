// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { expectDefined } from "../../../test-utils/expect-defined";
import type { SessionEndWarning } from "../../lib/auth/session-continuity/session-keeper";
import { SessionContext } from "../../lib/auth/session-provider";

const keeper = vi.hoisted(() => ({
  stop: vi.fn(),
  warn: null as ((warning: SessionEndWarning | null) => void) | null,
}));
vi.mock("../../lib/auth/session-continuity/session-keeper", () => ({
  keepSession: (onWarning: (warning: SessionEndWarning | null) => void) => {
    keeper.warn = onWarning;
    return keeper.stop;
  },
}));

import { SessionEndNotice } from "./session-end-notice";

const endsAt = new Date("2026-03-04T14:05:00Z").getTime();
const SESSION = {
  user: null,
  organization: { shortName: "Demo", fullName: "Product Team", timeZone: "Europe/Moscow" },
  isLoading: false,
};

function renderPage(locale: "ru" | "en" = "ru", isAuthenticated = true) {
  return render(
    <I18nProvider initialLocale={locale}>
      <SessionContext value={{ ...SESSION, isAuthenticated }}>
        <SessionEndNotice />
        <textarea aria-label="Text" />
      </SessionContext>
    </I18nProvider>,
  );
}

const warn = (warning: SessionEndWarning | null) => {
  act(() => {
    expectDefined(keeper.warn)(warning);
  });
};

/** A renewal that succeeds: the keeper takes the warning away, as after a real answer. */
function createRenewal() {
  return vi.fn(() => {
    expectDefined(keeper.warn)(null);
    return Promise.resolve();
  });
}

function focusField(): HTMLElement {
  const field = screen.getByLabelText("Text");
  fireEvent.change(field, { target: { value: "draft" } });
  act(() => {
    field.focus();
  });
  return field;
}

beforeEach(() => {
  keeper.warn = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SessionEndNotice", () => {
  it("shows nothing until the end is near", () => {
    renderPage();

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it.each([
    ["ru", "Сессия закончится в 17:05 МСК. Сохраните набранное.", "Продолжить работу"],
    ["en", "Your session ends at 5:05 PM MSK. Save what you have typed.", "Keep working"],
  ] as const)("offers to continue in the reader's language (%s)", (locale, text, button) => {
    renderPage(locale);
    const field = focusField();
    warn({ endsAt, renew: createRenewal() });

    expect(screen.getByRole("status")).toHaveTextContent(text);
    expect(screen.getByRole("button", { name: button })).toBeVisible();
    expect(field).toHaveFocus();
  });

  it.each([
    ["ru", "Вход закончится в 17:05 МСК. Сохраните набранное и войдите заново."],
    ["en", "Your sign-in ends at 5:05 PM MSK. Save what you have typed and sign in again."],
  ] as const)("has no button when the sign-in itself ends (%s)", (locale, text) => {
    renderPage(locale);
    warn({ endsAt, renew: null });

    expect(screen.getByRole("status")).toHaveTextContent(text);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("disappears after a renewal and keeps the text", async () => {
    renderPage();
    const field = focusField();
    const renew = createRenewal();
    warn({ endsAt, renew });

    fireEvent.click(screen.getByRole("button"));
    await act(() => Promise.resolve());

    expect(renew).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(field).toHaveValue("draft");
  });

  it("does not take the cursor from the field when pressed with a mouse", () => {
    renderPage();
    warn({ endsAt, renew: createRenewal() });
    const button = screen.getByRole("button");
    const press = createEvent.mouseDown(button);

    fireEvent(button, press);

    expect(press.defaultPrevented).toBe(true);
  });

  it("returns a keyboard user to the field", async () => {
    renderPage();
    const field = focusField();
    warn({ endsAt, renew: createRenewal() });
    const button = screen.getByRole("button");
    act(() => {
      button.focus();
    });

    fireEvent.click(button);
    await act(() => Promise.resolve());

    expect(field).toHaveFocus();
  });

  it("stays and can be pressed again when the renewal did not succeed", async () => {
    renderPage();
    const field = focusField();
    const answer = Promise.withResolvers<undefined>();
    const renew = vi.fn(() => answer.promise);
    warn({ endsAt, renew });
    const button = screen.getByRole("button");

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(renew).toHaveBeenCalledOnce();

    await act(async () => {
      answer.resolve(undefined);
      await answer.promise;
    });
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-busy");
    expect(screen.getByRole("status")).toHaveTextContent("Сессия закончится в 17:05 МСК");
    expect(field).toHaveValue("draft");
  });

  it("keeps no session for a page without a signed-in person", () => {
    renderPage("ru", false);

    expect(keeper.warn).toBeNull();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("stops keeping the session when the page is left", () => {
    renderPage().unmount();

    expect(keeper.stop).toHaveBeenCalledOnce();
  });
});

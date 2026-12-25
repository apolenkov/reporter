// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { Component, type JSX } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Stub Sentry — server SDK is not available in jsdom.
vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));

// global-error renders without the root layout, so it imports the app CSS
// itself; vitest cannot process the Tailwind stylesheet.
vi.mock("../styles/app.css", () => ({}));

import * as Sentry from "@sentry/nextjs";

import { LOCALE_COOKIE } from "../i18n/config";
import { THEME_COOKIE } from "../theme/config";
import GlobalError from "./global-error";

function makeError(message = "Test error"): Error & { digest?: string } {
  return Object.assign(new Error(message), { digest: "abc123" });
}

describe("GlobalError — global-error.tsx", () => {
  beforeEach(() => {
    document.cookie = `${LOCALE_COOKIE}=en; path=/`;
  });

  afterEach(() => {
    document.cookie = `${LOCALE_COOKIE}=; max-age=0; path=/`;
    document.cookie = `${THEME_COOKIE}=; max-age=0; path=/`;
  });

  it("renders a lang=en document with the failure announcement and recovery button", () => {
    const html = renderToStaticMarkup(<GlobalError error={makeError()} reset={vi.fn()} />);
    const doc = new DOMParser().parseFromString(html, "text/html");

    expect(doc.documentElement.getAttribute("lang")).toBe("en");
    const alert = doc.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Something went wrong");
    expect(alert?.textContent).toContain(
      "An unexpected error interrupted this page. Try again to continue.",
    );
    expect(alert?.textContent).not.toContain("Your data is safe");
    const btn = doc.querySelector("button");
    expect(btn?.getAttribute("type")).toBe("button");
  });

  it("clicking the recovery button invokes the reset callback", () => {
    const reset = vi.fn();
    const error = makeError();
    render(<GlobalError error={error} reset={reset} />, {
      container: document,
    });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledOnce();
    expect(vi.mocked(Sentry.captureException)).toHaveBeenCalledWith(error);
  });

  it("opens the page on retry after the dictionary failed to load", async () => {
    const registries = globalThis as { weeklyreportDictionaries?: unknown };
    const registered = registries.weeklyreportDictionaries;
    registries.weeklyreportDictionaries = undefined;
    vi.resetModules();
    let attempts = 0;
    const { messages: loaded } =
      await vi.importActual<typeof import("../i18n/dictionaries/en")>("../i18n/dictionaries/en");
    vi.doMock("../i18n/dictionaries/en", () => ({
      get messages() {
        attempts += 1;
        if (attempts === 1) throw new Error("offline");
        return loaded;
      },
    }));
    const { I18nProvider } = await import("../i18n/provider");
    const { default: Screen } = await import("./global-error");
    /**
     * The global error boundary of the App Router in small. It stays a class on purpose:
     * React reports render failures only to getDerivedStateFromError on a class, and this
     * boundary must sit above I18nProvider, because the failing dictionary `use` lives in
     * that provider. The app's QueryErrorBoundary cannot take this place — it renders its
     * own Alert through the translations of the provider that just failed, and its static
     * fallback gets neither the caught error nor a reset that clears the boundary.
     */
    class Boundary extends Component<{ readonly children: JSX.Element }, { error: Error | null }> {
      static getDerivedStateFromError(error: Error): { error: Error } {
        return { error };
      }

      override state: { error: Error | null } = { error: null };

      override render(): JSX.Element {
        const { error } = this.state;
        const reset = (): void => {
          this.setState({ error: null });
        };
        return error === null ? this.props.children : <Screen error={error} reset={reset} />;
      }
    }
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    // The provider suspends, so both steps need an awaited act scope.
    await act(() => {
      render(
        <Boundary>
          <I18nProvider initialLocale="en">
            <html lang="en">
              <body>
                <p>page opened</p>
              </body>
            </html>
          </I18nProvider>
        </Boundary>,
        { container: document },
      );
      return Promise.resolve();
    });
    const retry = await screen.findByRole("button", { name: "Try again" });
    await act(() => {
      fireEvent.click(retry);
      return Promise.resolve();
    });

    expect(await screen.findByText("page opened")).toBeInTheDocument();
    expect(attempts).toBe(2);
    expect(logged.mock.calls.flat().map(String).join(" ")).not.toContain("use()");
    logged.mockRestore();
    vi.doUnmock("../i18n/dictionaries/en");
    registries.weeklyreportDictionaries = registered;
  });

  it.each(["ru", ""])("renders Russian for the locale cookie «%s»", (value) => {
    document.cookie = `${LOCALE_COOKIE}=${value}; path=/`;
    const html = renderToStaticMarkup(<GlobalError error={makeError()} reset={vi.fn()} />);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.documentElement.getAttribute("lang")).toBe("ru");
    expect(doc.querySelector('[role="alert"]')?.textContent).toContain("Что-то пошло не так");
    expect(doc.querySelector("button")?.textContent).toBe("Попробовать снова");
  });

  it.each([
    ["dark", "dark"],
    ["light", "light"],
    ["blue", "light"],
    ["", "light"],
  ])("renders the theme attribute from the browser cookie «%s»", (value, expected) => {
    document.cookie = `${THEME_COOKIE}=${value}; path=/`;
    const html = renderToStaticMarkup(<GlobalError error={makeError()} reset={vi.fn()} />);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.documentElement.dataset.theme).toBe(expected);
  });

  it("opens light when the theme cookie is missing", () => {
    document.cookie = `${THEME_COOKIE}=; path=/; max-age=0`;
    expect(document.cookie).not.toContain(THEME_COOKIE);
    const html = renderToStaticMarkup(<GlobalError error={makeError()} reset={vi.fn()} />);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.documentElement.dataset.theme).toBe("light");
  });

  it("omits data-theme for the system choice", () => {
    document.cookie = `${THEME_COOKIE}=system; path=/`;
    const html = renderToStaticMarkup(<GlobalError error={makeError()} reset={vi.fn()} />);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.documentElement.dataset.theme).toBeUndefined();
  });
});

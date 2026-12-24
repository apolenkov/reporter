// The administration texts are a chunk of their own that the screens of /admin wait for.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { Component, type JSX, type ReactNode, Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const realm = globalThis as { weeklyreportDictionaries?: unknown };

/** A page with nothing loaded yet, as a browser starts. */
async function freshPage() {
  realm.weeklyreportDictionaries = undefined;
  vi.resetModules();
  return {
    registry: await import("./registry"),
    provider: await import("../provider"),
  };
}

class Boundary extends Component<{ readonly children: ReactNode }, { failed: boolean }> {
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override state = { failed: false };

  override render(): ReactNode {
    return this.state.failed ? <p>failed</p> : this.props.children;
  }
}

async function renderAdmin() {
  const { registry, provider } = await freshPage();
  const { AdminTextsProvider, I18nProvider, useSetAppLocale, useTranslations } = provider;
  const rendered: string[] = [];
  function Screen(): JSX.Element {
    const admin = useTranslations("adminCore");
    const setLocale = useSetAppLocale();
    const title = admin("shell.title");
    rendered.push(title);
    return (
      <button type="button" onClick={() => setLocale("en")}>
        {title}
      </button>
    );
  }
  // The provider suspends, so the render needs an awaited act scope.
  await act(() => {
    render(
      <Boundary>
        <Suspense fallback={null}>
          <I18nProvider initialLocale="ru">
            <AdminTextsProvider>
              <Screen />
            </AdminTextsProvider>
          </I18nProvider>
        </Suspense>
      </Boundary>,
    );
    return Promise.resolve();
  });
  return { registry, rendered };
}

describe("administration texts", () => {
  const registered = realm.weeklyreportDictionaries;
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock("./ru-admin");
    realm.weeklyreportDictionaries = registered;
  });

  it("are left out of a page outside /admin", async () => {
    const { registry } = await freshPage();
    const messages = await registry.loadMessages("ru");
    expect(messages.nav).toBeDefined();
    expect(messages.adminCore).toBeUndefined();
    expect(registry.messagesIfLoaded("ru", "admin")).toBeUndefined();
  });

  it("load together with the common texts", async () => {
    const { registry } = await freshPage();
    const messages = await registry.loadMessages("ru", "admin");
    expect(messages.nav).toBeDefined();
    expect(messages.adminCore).toBeDefined();
    expect(registry.loadMessages("ru", "admin")).toBe(registry.loadMessages("ru", "admin"));
  });

  it("are asked for again after a failed load", async () => {
    const { registry } = await freshPage();
    vi.doMock("./ru-admin", () => {
      throw new Error("offline");
    });
    const failed = registry.loadMessages("ru", "admin");
    await expect(failed).rejects.toThrow();
    expect(registry.loadMessages("ru", "admin")).toBe(failed);
    vi.doUnmock("./ru-admin");
    registry.forgetFailedLoad();
    await expect(registry.loadMessages("ru", "admin")).resolves.toHaveProperty("adminCore");
  });

  it("fail the screen when their chunk does not arrive", async () => {
    vi.doMock("./ru-admin", () => {
      throw new Error("offline");
    });
    await renderAdmin();
    expect(await screen.findByText("failed")).toBeInTheDocument();
  });

  it("change language together with the rest, without a frame of keys", async () => {
    const { rendered } = await renderAdmin();
    const button = await screen.findByRole("button", { name: "Администрирование" });
    await act(() => {
      fireEvent.click(button);
      return Promise.resolve();
    });
    expect(await screen.findByRole("button", { name: "Admin Panel" })).toBeInTheDocument();
    expect([...new Set(rendered)]).toEqual(["Администрирование", "Admin Panel"]);
  });
});

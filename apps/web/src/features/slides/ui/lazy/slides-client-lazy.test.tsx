// @vitest-environment jsdom

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";

type LazyModule = typeof import("./slides-client-lazy");

const network = { attempts: 0, online: true };

function fetchedDeck(label: string): () => JSX.Element {
  network.attempts += 1;
  if (!network.online) throw new Error("network unavailable");
  return () => <div role="region" aria-label={label} />;
}

beforeEach(() => {
  vi.resetModules();
  network.attempts = 0;
  network.online = true;
  // A mocked module that once loaded stays loaded, so every test registers it anew.
  vi.doMock("../head-slides-client", () => ({ HeadSlidesClient: fetchedDeck("Head deck") }));
  vi.doMock("../lead-slides-client", () => ({ LeadSlidesClient: fetchedDeck("Lead deck") }));
});

function Report({
  lazy,
  audience,
  ready = false,
  slides,
}: {
  readonly lazy: LazyModule;
  readonly audience: "head" | "lead";
  readonly slides: boolean;
  readonly ready?: boolean;
}): JSX.Element {
  lazy.useSlidesPreload(audience, ready);
  const deck =
    audience === "head" ? (
      <lazy.HeadSlidesClient />
    ) : (
      <lazy.LeadSlidesClient foreignContent={undefined} foreignContentPending={false} />
    );
  return (
    <I18nProvider initialLocale="en">
      <input aria-label="Unsaved text" defaultValue="typed before the switch" />
      {slides ? deck : null}
    </I18nProvider>
  );
}

const CASES = [
  { audience: "head", name: "Head deck" },
  { audience: "lead", name: "Lead deck" },
] as const;

describe("slides fetched apart from the report", () => {
  it.each(CASES)("holds the place of the $audience deck until it arrives", async (scenario) => {
    const lazy = await import("./slides-client-lazy");
    const { container } = render(<Report lazy={lazy} audience={scenario.audience} slides />);

    expect(container.querySelector('[data-slot="skeleton"], .skeleton')).not.toBeNull();
    expect(await screen.findByRole("region", { name: scenario.name })).toBeInTheDocument();
    expect(container.querySelector('[data-slot="skeleton"], .skeleton')).toBeNull();
  });

  it.each(CASES)("shows the preloaded $audience deck at once", async (scenario) => {
    const lazy = await import("./slides-client-lazy");
    const page = (slides: boolean, ready = true) => (
      <Report lazy={lazy} audience={scenario.audience} slides={slides} ready={ready} />
    );
    const { rerender } = render(page(false, false));
    await vi.dynamicImportSettled();
    expect(network.attempts).toBe(0);
    rerender(page(false));
    await waitFor(() => {
      expect(network.attempts).toBe(1);
    });
    await vi.dynamicImportSettled();

    network.online = false;
    rerender(page(true));

    expect(screen.getByRole("region", { name: scenario.name })).toBeInTheDocument();
    expect(network.attempts).toBe(1);
  });

  it.each(CASES)("keeps the page and offers the $audience deck again", async (scenario) => {
    network.online = false;
    const lazy = await import("./slides-client-lazy");
    render(<Report lazy={lazy} audience={scenario.audience} slides />);

    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.getByLabelText("Unsaved text")).toHaveValue("typed before the switch");

    network.online = true;
    await userEvent.click(retry);

    expect(await screen.findByRole("region", { name: scenario.name })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
});

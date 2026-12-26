// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const deck = vi.hoisted(() => ({ missing: false }));
vi.mock("../../../slides/ui/lazy/slides-client-lazy", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../../slides/ui/lazy/slides-client-lazy")>();
  return {
    ...original,
    HeadSlidesClient: (props: Parameters<typeof original.HeadSlidesClient>[0]) =>
      deck.missing ? null : <original.HeadSlidesClient {...props} />,
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/head/report",
  useSearchParams: () => new URLSearchParams(),
}));

import { I18nProvider } from "../../../../i18n/provider";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined";
import { HeadReportShell } from "../../../report-pages/ui/head/head-report-shell";
import { REPORT_ID } from "../../../report-pages/ui/weekly/tests/weekly-report-page-harness";
import { link, node, SESSION } from "./screens-lost-connection.test-support";

const WORDS = {
  en: { publish: /Publish/, advice: "Refresh the data first", retry: "Retry" },
  ru: { publish: /Опубликовать/, advice: "Сначала обновите данные", retry: "Повторить" },
} as const;

const CASES = (["en", "ru"] as const).flatMap((locale) =>
  (["form", "slides", "missing"] as const).map((mode) => [mode, locale] as const),
);

describe("publishing waits for fresh data", () => {
  it.each(CASES)("%s, %s", async (mode, locale) => {
    deck.missing = mode === "missing";
    const words = WORDS[locale];
    link.offline = false;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
    });
    render(
      <I18nProvider initialLocale={locale}>
        <QueryClientProvider client={client}>
          <SessionContext.Provider value={SESSION}>
            <TRPCProxyContext.Provider value={node([]) as TRPCProxy}>
              <HeadReportShell reportId={REPORT_ID} mode={mode === "missing" ? "slides" : mode} />
            </TRPCProxyContext.Provider>
          </SessionContext.Provider>
        </QueryClientProvider>
      </I18nProvider>,
    );
    const publish = () => screen.getByRole("button", { name: words.publish });
    await waitFor(() => {
      expect(publish()).toBeEnabled();
    });
    expect(screen.queryByText(words.advice)).not.toBeInTheDocument();

    link.offline = true;
    await act(async () => {
      await client.refetchQueries({ type: "active" });
    });
    await waitFor(() => {
      expect(screen.getByText(words.advice)).toBeVisible();
    });
    expect(publish()).toBeDisabled();

    link.offline = false;
    if (deck.missing) expect(screen.queryByTestId("stale-data-notice")).toBeNull();
    const notice = deck.missing
      ? expectDefined(screen.getByText(words.advice).parentElement)
      : await screen.findByTestId("stale-data-notice");
    const retry = within(notice).getByRole("button", { name: words.retry });
    if (!deck.missing) expect(screen.getAllByRole("button", { name: words.retry })).toHaveLength(1);
    fireEvent.click(retry);
    await waitFor(() => {
      expect(screen.queryByText(words.advice)).not.toBeInTheDocument();
    });
    expect(publish()).toBeEnabled();
  });
});

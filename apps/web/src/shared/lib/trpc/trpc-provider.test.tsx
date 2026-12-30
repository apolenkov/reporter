import { useQueryClient } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import superjson from "superjson";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LocaleSwitcher } from "../../../i18n/locale-switcher";
import { I18nProvider } from "../../../i18n/provider";
import { ThemeProvider } from "../../../theme/provider";
import { installClientLogger } from "../telemetry/client-logger";
import { useTRPC } from "./trpc-context";
import { TRPCProvider } from "./trpc-provider";

const providerMocks = vi.hoisted(() => ({
  installClientLogger: vi.fn<() => void>(),
  providerValues: vi.fn<(queryClient: unknown, trpc: unknown) => void>(),
  toasterProps: vi.fn<(props: Record<string, unknown>) => void>(),
  transportOptions: vi.fn<(options: unknown) => void>(),
}));

vi.mock("../telemetry/client-logger", () => ({
  installClientLogger: providerMocks.installClientLogger,
}));

vi.mock("@weeklyreport/ui/components/ui/sheet/sonner", () => ({
  Toaster: (props: Record<string, unknown>) => {
    providerMocks.toasterProps(props);
    return <div data-testid="toaster" />;
  },
}));

vi.mock("@trpc/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@trpc/client")>();
  return {
    ...actual,
    httpBatchLink: (options: Parameters<typeof actual.httpBatchLink>[0]) => {
      providerMocks.transportOptions(options);
      return actual.httpBatchLink(options);
    },
  };
});

vi.mock("./trpc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./trpc")>();
  return {
    ...actual,
    makeTRPCProxy: (queryClient: Parameters<typeof actual.makeTRPCProxy>[0]) => {
      const trpc = actual.makeTRPCProxy(queryClient);
      providerMocks.providerValues(queryClient, trpc);
      return trpc;
    },
  };
});

function ContextConsumer() {
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const providerValues = providerMocks.providerValues.mock.calls.at(-1);
  return (
    <div data-testid="provider-context">
      {String(queryClient === providerValues?.[0] && trpc === providerValues[1])}
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("superjson Date roundtrip (smoke)", () => {
  it("serializes and deserializes Date objects identically", () => {
    const original = new Date("2026-04-25T10:00:00Z");
    const serialized = superjson.serialize({ d: original });
    const deserialized = superjson.deserialize<{ d: Date }>(serialized);
    expect(deserialized.d).toBeInstanceOf(Date);
    expect(deserialized.d.getTime()).toBe(original.getTime());
  });

  it("configures every HTTP transport with the Date-capable transformer", () => {
    render(
      <TRPCProvider>
        <div />
      </TRPCProvider>,
    );

    const transportOptions = providerMocks.transportOptions.mock.calls.map(([options]) => options);
    expect(transportOptions).toHaveLength(2);
    transportOptions.forEach((options) => {
      expect(options).toEqual(expect.objectContaining({ transformer: superjson }));
    });
    const transformer = (transportOptions[0] as { transformer: typeof superjson }).transformer;
    const original = new Date("2026-04-25T10:00:00Z");
    const restored = transformer.deserialize<{ date: Date }>(
      transformer.serialize({ date: original }),
    );
    expect(restored.date).toEqual(original);
  });
});

describe("TRPCProvider", () => {
  it("updates the notification region label when the interface language changes", async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider initialLocale="ru">
        <TRPCProvider>
          <LocaleSwitcher />
        </TRPCProvider>
      </I18nProvider>,
    );
    expect(providerMocks.toasterProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ containerAriaLabel: "Уведомления" }),
    );
    await user.click(screen.getByRole("button", { name: "English" }));
    expect(providerMocks.toasterProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ containerAriaLabel: "Notifications" }),
    );
  });

  it.each(["light", "dark", "system"] as const)("uses the %s notification theme", (theme) => {
    render(
      <ThemeProvider initialTheme={theme}>
        <TRPCProvider>{null}</TRPCProvider>
      </ThemeProvider>,
    );
    expect(providerMocks.toasterProps).toHaveBeenLastCalledWith(expect.objectContaining({ theme }));
  });

  it("installs logging and provides query, tRPC, and toaster wiring", async () => {
    render(
      <TRPCProvider>
        <ContextConsumer />
      </TRPCProvider>,
    );

    await waitFor(() => {
      expect(installClientLogger).toHaveBeenCalledOnce();
    });
    expect(screen.getByTestId("provider-context")).toHaveTextContent("true");
    expect(screen.getByTestId("toaster")).toBeInTheDocument();
    expect(providerMocks.toasterProps).toHaveBeenCalledWith({
      containerAriaLabel: "Notifications",
      duration: 5000,
      position: "top-center",
      richColors: true,
      theme: "light",
    });
  });
});

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "@weeklyreport/ui/components/ui/sheet/sonner";
import { type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";

const sonnerMocks = vi.hoisted(() => ({
  props: vi.fn<(props: Record<string, unknown>) => void>(),
}));

vi.mock("sonner", async (importOriginal) => {
  const actual = await importOriginal<typeof import("sonner")>();
  return {
    ...actual,
    Toaster: (props: ComponentProps<typeof actual.Toaster>) => {
      sonnerMocks.props(props as Record<string, unknown>);
      return <actual.Toaster {...props} />;
    },
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Toaster", () => {
  it("uses the success tokens for rich-color toast contrast", () => {
    render(<Toaster richColors />);

    const props = sonnerMocks.props.mock.calls[0]?.[0];
    expect(props).toBeDefined();
    if (!props) return;
    expect(props.richColors).toBe(true);
    expect(props.theme).toBe("light");
    expect(props.className).toBe("toaster group");
    expect(props.style).toEqual(
      expect.objectContaining({
        "--success-bg": "var(--color-success)",
        "--success-border": "var(--color-success-foreground)",
        "--success-text": "var(--color-success-foreground)",
        zIndex: "var(--layer-toast)",
      }),
    );
    const loadingIcon = (props.icons as { readonly loading?: ReactNode }).loading;
    const { container } = render(loadingIcon);
    expect(container.querySelector("svg")).toHaveClass(
      "animate-spin",
      "motion-reduce:animate-none",
    );
  });

  it("keeps an error until the user closes it and lets other messages expire", async () => {
    render(
      <I18nProvider initialLocale="ru">
        <Toaster duration={50} />
      </I18nProvider>,
    );
    act(() => {
      toast.success("Saved");
      toast.error("Save failed");
    });
    await screen.findByText("Saved");
    await waitFor(() => expect(screen.queryByText("Saved")).not.toBeInTheDocument());
    expect(screen.getByText("Save failed")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    await waitFor(() => expect(screen.queryByText("Save failed")).not.toBeInTheDocument());
  });
});

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AppLocale } from "../../../../../i18n/config";
import { I18nProvider } from "../../../../../i18n/provider";
import {
  type Confirmation,
  PromptActions,
} from "../../ai-feature-prompts/settings-ai-prompt-actions";

function renderActions(
  locale: AppLocale,
  props: Partial<React.ComponentProps<typeof PromptActions>> = {},
) {
  const onConfirmed = vi.fn<(confirmation: Confirmation, close: () => void) => void>();
  const actions = (
    <PromptActions
      busy={false}
      canDraft
      canActivate
      canRestore
      canDiscard
      draftPending={false}
      activatePending={false}
      restorePending={false}
      discardPending={false}
      dirty={false}
      failures={{ activate: undefined, restore: undefined, discard: undefined }}
      onDraft={vi.fn()}
      onConfirmationOpen={vi.fn()}
      onConfirmed={onConfirmed}
      {...props}
    />
  );
  render(<I18nProvider initialLocale={locale}>{actions}</I18nProvider>);
  return onConfirmed;
}

describe("PromptActions confirmations", () => {
  it.each([
    ["en", "activate", ["Activate", "The assistant starts using this version immediately."]],
    ["en", "restore", ["Restore", "This version becomes active immediately"]],
    ["en", "discard", ["Discard", "This attempt is deleted permanently."]],
    ["ru", "activate", ["Активировать", "Помощник сразу начнёт работать по этой версии."]],
    ["ru", "restore", ["Восстановить", "Версия сразу станет активной"]],
    ["ru", "discard", ["Удалить", "удалится без возможности восстановления"]],
  ] as const)("%s: %s says what it does before it runs", async (locale, action, [label, says]) => {
    const user = userEvent.setup();
    const onConfirmed = renderActions(locale);
    await user.click(screen.getByRole("button", { name: label }));

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent(says);
    expect(onConfirmed).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: label }));

    expect(onConfirmed).toHaveBeenCalledExactlyOnceWith(action, expect.any(Function));
    // The window waits for the server; its host closes it.
    expect(dialog).toBeInTheDocument();
  });

  it("names the reason of a refusal in the open window", async () => {
    const user = userEvent.setup();
    renderActions("en", {
      failures: { activate: "Activation is stale.", restore: undefined, discard: undefined },
    });
    await user.click(screen.getByRole("button", { name: "Activate" }));

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Activation is stale.");
    expect(within(dialog).getByRole("button", { name: "Retry" })).toBeEnabled();
  });
});

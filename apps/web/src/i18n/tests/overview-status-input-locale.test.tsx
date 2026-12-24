// @vitest-environment jsdom

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";

import type { StatusOverviewItem } from "../../features/report-sections/model/status-overview-next-step/status-overview";
import { useOverviewStatusInput } from "../../features/report-sections/ui/use-item-reply-composer/use-overview-status-input";
import { LocaleSwitcher } from "../locale-switcher";
import { I18nProvider } from "../provider";

const ITEM: StatusOverviewItem = {
  key: "current:stable-1",
  recordId: "item-1",
  stableId: "stable-1",
  source: "current",
  editTarget: { recordId: "item-1", source: "current" },
  text: "Ship importer",
  tag: "delivery",
  stageNames: ["Development"],
  pausedReason: null,
  resolution: null,
  outcomeHistory: [],
  comments: [],
  canResolve: true,
  canRestore: false,
  workflowStatus: "in_progress",
  continuity: null,
};

function StatusInputHarness({ onSetStatus }: { readonly onSetStatus: () => Promise<never> }) {
  const flow = useOverviewStatusInput(ITEM, onSetStatus);
  const [draft, setDraft] = useState("");
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          flow.choose(ITEM, "paused", { focusKey: "focus" });
        }}
      >
        Open status input
      </button>
      <button
        type="button"
        onClick={() => {
          flow.pause(draft);
        }}
      >
        Save draft status
      </button>
      <input
        aria-label="Status draft"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
      />
      <p data-testid="open-hint">{flow.lockReason ?? ""}</p>
      {flow.error === null ? null : <p role="alert">{flow.error}</p>}
    </div>
  );
}

it("keeps the draft and retranslates the open hint and error when the language switches", async () => {
  const user = userEvent.setup();
  const onSetStatus = vi.fn(() => Promise.reject(new Error("")));
  render(
    <I18nProvider initialLocale="ru">
      <LocaleSwitcher />
      <StatusInputHarness onSetStatus={onSetStatus} />
    </I18nProvider>,
  );

  await user.click(screen.getByRole("button", { name: "Open status input" }));
  expect(screen.getByTestId("open-hint")).toHaveTextContent(
    "Сохраните или сбросьте открытый ввод статуса, прежде чем выбирать другой статус.",
  );
  await user.type(screen.getByRole("textbox", { name: "Status draft" }), "Черновик причины");
  await user.click(screen.getByRole("button", { name: "Save draft status" }));
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Не удалось сохранить статус. Попробуйте снова.",
    );
  });

  await user.click(screen.getByRole("button", { name: "English" }));

  expect(screen.getByRole("textbox", { name: "Status draft" })).toHaveValue("Черновик причины");
  expect(screen.getByTestId("open-hint")).toHaveTextContent(
    "Save or discard the open status input before choosing another status.",
  );
  expect(screen.getByRole("alert")).toHaveTextContent("The status could not be saved. Try again.");
});

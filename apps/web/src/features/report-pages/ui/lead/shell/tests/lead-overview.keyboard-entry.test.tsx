import { QueryClient } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { KeyboardCommandsProvider } from "../../../../../keyboard-commands";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { pollUntil, PROJECT_ID, REPORT_ID, Wrapper } from "./lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

type DraftRequest = Pick<ReportSectionReadModel, "items" | "version">;

function saveWithIdentity() {
  let created = 0;
  return vi.fn((input: unknown, current: ReportSectionReadModel) => {
    const draft = input as DraftRequest;
    created += 1;
    return Promise.resolve({
      ...current,
      version: draft.version + 1,
      items: draft.items.map((item) =>
        item.stableId
          ? item
          : {
              ...item,
              id: `a0000000-0000-4000-8000-0000000000${String(20 + created)}`,
              stableId: `a0000000-0000-4000-8000-0000000000${String(40 + created)}`,
            },
      ),
    });
  });
}

const OTHER_REPORT_ID = "a0000000-0000-4000-8000-0000000000f1";

it("moves focus to a new empty field of the same week after Ctrl+Shift+Enter and keeps typed text", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (reportId: string) => (
    <Wrapper inputProvider client={client} reportId={reportId} saveDraft={saveDraft}>
      <KeyboardCommandsProvider>
        <LeadForm reportId={reportId} mode="overview" />
      </KeyboardCommandsProvider>
    </Wrapper>
  );
  const view = render(page(REPORT_ID));
  const entryLabel = "Add what happened — Payments, This week";
  const entry = await screen.findByRole("textbox", { name: entryLabel });
  await user.type(entry, "First record");
  const composer = await pollUntil(() => {
    const field = screen.getByRole("textbox", { name: entryLabel });
    expect(field).toHaveValue("First record");
    return field;
  });
  composer.focus();
  await user.keyboard("{Control>}{Shift>}{Enter}{/Shift}{/Control}");
  await pollUntil(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  const saved = (saveDraft.mock.calls[0]?.[0] as DraftRequest).items.find(
    (item) => item.text === "First record",
  );
  expect(saved?.type).toBe("current");
  expect(saved?.projectId).toBe(PROJECT_ID);
  const nextEntry = await pollUntil(() => {
    const field = screen.getByRole("textbox", { name: entryLabel });
    expect(field).toHaveValue("");
    expect(field).toHaveFocus();
    return field;
  });

  await user.type(nextEntry, "Draft survives");
  await pollUntil(() => {
    expect(screen.getByRole("textbox", { name: entryLabel })).toHaveValue("Draft survives");
  });
  const composerField = screen.getByRole("textbox", { name: entryLabel });
  composerField.focus();
  await user.keyboard("{Control>}k{/Control}");
  const palette = await screen.findByRole("dialog");
  expect(within(palette).getByRole("combobox")).toHaveFocus();
  await user.keyboard("{Escape}");
  await pollUntil(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(screen.getByRole("textbox", { name: entryLabel })).toHaveValue("Draft survives");
  expect(composerField).toHaveFocus();

  view.rerender(page(OTHER_REPORT_ID));
  await pollUntil(() => {
    expect(screen.queryByText("Draft survives")).toBeNull();
  });
  view.rerender(page(REPORT_ID));
  await pollUntil(() => {
    expect(screen.getByRole("textbox", { name: entryLabel })).toHaveValue("Draft survives");
  });
}, 30_000);

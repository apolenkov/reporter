// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";

const network = { attempts: 0, online: false };

import { I18nProvider } from "../../../../../../i18n/provider";
import { buildLeadFormLoadedViewModel } from "../../../../../report-sections";
import { makeDraftMergeSection } from "../../../../../report-sections/model/lead-form/draft/lead-form-draft-merge-test-fixtures";
import type { LeadFormDialogsLazy } from "./lead-form-dialogs-lazy";

type LazyModule = typeof import("./lead-form-dialogs-lazy");

const NOT_LOADED = "The window did not load";

function submitDialogProps(): ComponentProps<typeof LeadFormDialogsLazy> {
  const section = makeDraftMergeSection();
  return {
    viewModel: buildLeadFormLoadedViewModel({
      active: section,
      draftSection: section,
      serverReadOnly: false,
      canRequestReopen: false,
      publishedLineage: { itemStableIds: [], decisionStableIds: [] },
      history: [],
      crossAuthors: [],
      foreignContent: undefined,
      isEveryone: false,
      visibilityHydrated: true,
      isForeignSlidesDeck: false,
      isSubmitted: false,
      selectedPeriodId: null,
      showArchivePeriods: false,
    }),
    quickAdd: {
      quickAddItem: null,
      onQuickAddSave: vi.fn(),
      onQuickAddCancel: vi.fn(),
      risksAddSignal: 0,
      decisionsAddSignal: 0,
      riskPrefill: null,
      onRisksChange: vi.fn(),
      onDecisionsChange: vi.fn(),
    },
    writeActions: {
      showSubmitConfirm: false,
      cancelSubmit: vi.fn(),
      handleConfirmSubmit: vi.fn(),
      submitPending: false,
      showReopenDialog: false,
      reopenPending: false,
      reopenError: null,
      handleRequestReopen: vi.fn(),
      closeReopenDialog: vi.fn(),
      showRevokeDialog: false,
      revokePending: false,
      revokeFailure: null,
      confirmRevoke: vi.fn(),
      cancelRevoke: vi.fn(),
      pendingFillFrom: false,
      fillFromPending: false,
      confirmPendingFillFrom: vi.fn(),
      cancelPendingFillFrom: vi.fn(),
    },
    unsetOwnStageCount: 0,
    draftSection: section,
    isSlidesMode: false,
  };
}

function Page({
  Dialogs,
  isSlidesMode = false,
}: {
  readonly Dialogs: LazyModule["LeadFormDialogsLazy"];
  readonly isSlidesMode?: boolean;
}) {
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [risksAddSignal, setRisksAddSignal] = useState(0);
  const [props] = useState(submitDialogProps);
  return (
    <I18nProvider initialLocale="en">
      <input aria-label="Unsaved text" defaultValue="typed before the failure" />
      <button
        type="button"
        onClick={() => {
          setShowSubmitConfirm(true);
        }}
      >
        Submit
      </button>
      <button
        type="button"
        onClick={() => {
          setRisksAddSignal((count) => count + 1);
        }}
      >
        Add risk
      </button>
      <Dialogs
        {...props}
        isSlidesMode={isSlidesMode}
        quickAdd={{ ...props.quickAdd, risksAddSignal }}
        writeActions={{
          ...props.writeActions,
          showSubmitConfirm,
          cancelSubmit: () => {
            setShowSubmitConfirm(false);
          },
        }}
      />
    </I18nProvider>
  );
}

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const offer = () => screen.findByRole("alertdialog", { name: NOT_LOADED });

beforeEach(() => {
  vi.resetModules();
  network.attempts = 0;
  network.online = false;
  // A mocked module that once loaded stays loaded, so every test registers it anew.
  vi.doMock("../lead-form-dialogs/lead-form-dialogs", () => {
    network.attempts += 1;
    if (!network.online) throw new Error("network unavailable");
    return { LeadFormDialogs: () => <div role="dialog" aria-label="Submit report" /> };
  });
});

it("keeps the page while the dialog fails to load and opens it on Retry", async () => {
  const { LeadFormDialogsLazy: Dialogs, preloadLeadFormDialogs } =
    await import("./lead-form-dialogs-lazy");
  render(<Page Dialogs={Dialogs} />);
  // A phone sends hover and press together: both wait for the same failed fetch.
  preloadLeadFormDialogs();
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));

  expect(await offer()).toBeInTheDocument();
  expect(screen.getByLabelText("Unsaved text")).toHaveValue("typed before the failure");

  // Still offline: the offer comes back.
  await press("Retry");
  await waitFor(() => {
    expect(network.attempts).toBe(2);
  });
  expect(await offer()).toBeInTheDocument();

  network.online = true;
  await press("Retry");
  expect(await screen.findByRole("dialog", { name: "Submit report" })).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it.each([
  { button: "Submit", isSlidesMode: false },
  { button: "Add risk", isSlidesMode: true },
])("withdraws a closed $button request and takes the next press as new", async (scenario) => {
  const { LeadFormDialogsLazy: Dialogs } = await import("./lead-form-dialogs-lazy");
  render(<Page Dialogs={Dialogs} isSlidesMode={scenario.isSlidesMode} />);

  await press(scenario.button);
  await offer();
  await press("Close");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByRole("button", { name: scenario.button })).toHaveFocus();

  network.online = true;
  await press(scenario.button);
  expect(await screen.findByRole("dialog", { name: "Submit report" })).toBeInTheDocument();
});

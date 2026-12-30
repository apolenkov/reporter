import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { runApprovedClientNavigation } from "../../../../../../shared/lib/leave-guard/leave-guard";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  ACTIVITY_ID,
  echoSaveDraft,
  PROJECT_ID,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";
import * as sections from "../tests/lead-status-overview.section.fixtures";
import { readEntryDraft, saveEntryDraft } from "./entry-reload";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const plan = "Plan something — Payments, Next week";
const other = "Add what happened — Payments, This week";
const note = "XYZ";

afterEach(() => {
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openForm(saveDraft: ReturnType<typeof echoSaveDraft>, reportId = REPORT_ID) {
  return render(
    <Wrapper inputProvider saveDraft={saveDraft} reportId={reportId}>
      <LeadForm reportId={reportId} mode="overview" />
    </Wrapper>,
  );
}

it("restores only unsent typing in its field, then forgets it after saving", async () => {
  vi.stubGlobal("navigation", new EventTarget());
  const user = userEvent.setup();
  const save = echoSaveDraft();
  const first = openForm(save);
  await user.type(await screen.findByRole("textbox", { name: plan }), note);
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  const second = openForm(save);
  await screen.findByRole("textbox", { name: other });
  expect(screen.queryByDisplayValue(note)).toHaveAccessibleName(plan);
  expect(screen.getByRole("textbox", { name: other })).toHaveValue("");
  expect(save).not.toHaveBeenCalled();
  await user.click(screen.getByDisplayValue(note));
  await user.keyboard("{Enter}");
  await waitFor(() => {
    expect(save).toHaveBeenCalledOnce();
    expect(screen.queryByDisplayValue(note)).toBeNull();
  });
  expect(screen.getByRole("textbox", { name: plan })).toHaveFocus();
  window.dispatchEvent(new Event("pagehide"));
  second.unmount();
  openForm(save);
  expect(await screen.findByRole("textbox", { name: plan })).toHaveValue("");
  expect(save).toHaveBeenCalledOnce();
});

it.each(["Risk", "Decision"])(
  "restores an unsent %s on a normal navigation without submitting",
  async (field) => {
    const user = userEvent.setup();
    const save = echoSaveDraft();
    const first = openForm(save);
    const unit = await screen.findByRole("article", { name: /Payments/u });
    await user.click(within(unit).getByRole("button", { name: `+ ${field}` }));
    const modal = await screen.findByRole("dialog");
    await user.type(within(modal).getByRole("textbox", { name: field }), note);
    window.dispatchEvent(new Event("pagehide"));
    first.unmount();
    openForm(save);
    expect(await screen.findByDisplayValue(note)).toHaveAccessibleName(field);
    expect(save).not.toHaveBeenCalled();
  },
);

it("restores unsent edits on the same record", async () => {
  const user = userEvent.setup();
  const save = echoSaveDraft();
  const first = openForm(save);
  await user.click(await screen.findByRole("button", { name: "Edit details: Current work" }));
  const dialog = await screen.findByRole("dialog", { name: "Item" });
  await user.type(within(dialog).getByDisplayValue("Current work"), note);
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  openForm(save);
  expect(await screen.findByDisplayValue(`Current work${note}`)).toBeVisible();
  expect(save).not.toHaveBeenCalled();
});

it("recovers a weekly note only in the same activity without sending it", async () => {
  const user = userEvent.setup();
  const save = echoSaveDraft();
  const open = () =>
    render(
      <Wrapper inputProvider withActivity saveDraft={save}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
  const start = async () =>
    user.click(await screen.findByTestId(`activity-fields-edit-${ACTIVITY_ID}`));
  const first = open();
  await start();
  const field = screen.getByTestId(`activity-description-${ACTIVITY_ID}`);
  await user.clear(field);
  await user.type(field, note);
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  open();
  await start();
  expect(await screen.findByDisplayValue(note)).toBeVisible();
  expect(save).not.toHaveBeenCalled();
});

it.each(["Plan", "Risk"])("keeps a refused %s across reload without resending", async (kind) => {
  const user = userEvent.setup();
  const save = echoSaveDraft().mockRejectedValueOnce(new Error("offline"));
  const first = openForm(save);
  if (kind === "Plan") {
    await user.type(await screen.findByRole("textbox", { name: plan }), note);
    await user.keyboard("{Enter}");
  } else {
    const unit = await screen.findByRole("article", { name: /Payments/u });
    await user.click(within(unit).getByRole("button", { name: "+ Risk" }));
    const modal = within(await screen.findByRole("dialog"));
    await user.type(modal.getByRole("textbox", { name: "Risk" }), note);
    await user.click(modal.getByRole("button", { name: "Save" }));
  }
  await waitFor(() => {
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent(
      "Some changes are not saved",
    );
  });
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  openForm(save);
  expect(await screen.findByDisplayValue(note)).toHaveAccessibleName(kind === "Plan" ? plan : kind);
  expect(save).toHaveBeenCalledOnce();
});

it.each([PROJECT_ID, ACTIVITY_ID])(
  "keeps an unavailable risk in unit %s on pagehide",
  async (unitId) => {
    const { authorId, reportSectionId } = sections.buildOverviewSection({});
    const scope = { userId: authorId, sectionId: reportSectionId, reportId: REPORT_ID };
    const draft = {
      kind: "risk",
      unitKind: "product",
      unitId,
      stableId: REPORT_ID,
      text: note,
      impact: null,
      mitigation: null,
      severity: "blocked",
      stageNames: [],
    } as const;
    expect(saveEntryDraft(scope, draft)).toBe(true);
    const save = echoSaveDraft();
    openForm(save);
    await screen.findByRole("textbox", { name: plan });
    expect(screen.queryByDisplayValue(note)).toBeNull();
    window.dispatchEvent(new Event("pagehide"));
    expect(readEntryDraft(scope)).toEqual(draft);
    expect(save).not.toHaveBeenCalled();
  },
);

async function checkOtherUser(save: ReturnType<typeof echoSaveDraft>) {
  const section = sections.buildOverviewSection({});
  const fixture = vi.spyOn(sections, "buildOverviewSection").mockReturnValue({
    ...section,
    authorId: crypto.randomUUID(),
  });
  const stranger = openForm(save);
  expect(await screen.findByRole("textbox", { name: other })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: plan })).toHaveValue("");
  stranger.unmount();
  fixture.mockRestore();
}

async function refusedPaste() {
  const save = echoSaveDraft().mockRejectedValueOnce(new Error("offline"));
  const first = openForm(save);
  const field = await screen.findByRole("textbox", { name: other });
  const text = "Alpha\nBeta";
  fireEvent.paste(field, { clipboardData: { getData: () => text } });
  await screen.findByRole("button", { name: "Retry save" });
  return { save, first, text };
}

it("restores a refused paste and waiting input without replaying either", async () => {
  const user = userEvent.setup();
  const { save, first, text } = await refusedPaste();
  fireEvent.change(screen.getByRole("textbox", { name: plan }), { target: { value: note } });
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  await checkOtherUser(save);
  const second = openForm(save);
  const restored = await screen.findByRole("textbox", { name: other });
  expect(restored).toHaveValue(text);
  expect(screen.getByRole("textbox", { name: plan })).toHaveValue(note);
  expect(save).toHaveBeenCalledOnce();
  fireEvent.change(restored, { target: { value: "" } });
  window.dispatchEvent(new Event("pagehide"));
  second.unmount();
  openForm(save);
  expect(await screen.findByRole("textbox", { name: other })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: plan })).toHaveValue(note);
  expect(save).toHaveBeenCalledOnce();
  await user.click(screen.getByRole("textbox", { name: plan }));
  await user.keyboard("{Enter}");
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText(note)).toHaveLength(1);
  });
});

it("does not offer a paste already saved despite a lost response", async () => {
  const { save, first } = await refusedPaste();
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  const sent = save.mock.calls[0]?.[0] as Pick<
    ReturnType<typeof sections.buildOverviewSection>,
    "items"
  >;
  const additionalItems = sent.items.filter((item) => ["Alpha", "Beta"].includes(item.text));
  expect(additionalItems).toHaveLength(2);
  render(
    <Wrapper inputProvider saveDraft={save} additionalItems={additionalItems}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByRole("textbox", { name: other })).toHaveValue("");
  expect(screen.getAllByText("Alpha")).toHaveLength(1);
  expect(screen.getAllByText("Beta")).toHaveLength(1);
  expect(save).toHaveBeenCalledOnce();
});

it("drops a buffered paste on approved leave", async () => {
  const save = echoSaveDraft();
  const first = openForm(save);
  const field = await screen.findByRole("textbox", { name: other });
  fireEvent.change(field, { target: { value: "Alpha\nBeta" } });
  expect(field).toHaveValue("Alpha\nBeta");
  runApprovedClientNavigation(() => {
    window.dispatchEvent(new Event("pagehide"));
  });
  first.unmount();
  openForm(save);
  expect(await screen.findByRole("textbox", { name: other })).toHaveValue("");
  expect(save).not.toHaveBeenCalled();
});

it("submits a restored paste only on Enter and clears it after success", async () => {
  const { save, first, text } = await refusedPaste();
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  const second = openForm(save);
  const field = await screen.findByRole("textbox", { name: other });
  expect(field).toHaveValue(text);
  expect(save).toHaveBeenCalledOnce();
  fireEvent.keyDown(field, { key: "Enter" });
  await waitFor(() => {
    expect(field).toHaveValue("");
    expect(save).toHaveBeenCalledTimes(2);
  });
  expect(screen.getAllByText("Alpha")).toHaveLength(1);
  expect(screen.getAllByText("Beta")).toHaveLength(1);
  window.dispatchEvent(new Event("pagehide"));
  second.unmount();
  openForm(save);
  expect(await screen.findByRole("textbox", { name: other })).toHaveValue("");
  expect(save).toHaveBeenCalledTimes(2);
});

it("restores input in a project without stages and excludes projects assigned to others", async () => {
  const section = sections.buildOverviewSection({});
  vi.spyOn(sections, "buildOverviewSection").mockReturnValue({
    ...section,
    projects: section.projects.map((project) => ({
      ...project,
      ownedStages: [],
      stageSet: project.projectId === PROJECT_ID ? [] : project.stageSet,
    })),
    items: [],
  });
  const save = echoSaveDraft();
  const first = openForm(save);
  const field = await screen.findByRole("textbox", { name: plan });
  fireEvent.change(field, { target: { value: note } });
  window.dispatchEvent(new Event("pagehide"));
  first.unmount();
  openForm(save);
  expect(await screen.findByDisplayValue(note)).toHaveAccessibleName(plan);
  expect(screen.queryByRole("textbox", { name: /Plan something — Analytics/u })).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { editsSince } from "../../model/autosave/unsaved-edits/unsaved-edit";
import type { UnsavedEditsHandle } from "../../model/autosave/unsaved-edits/use-unsaved-edits";
import {
  CURRENT_ITEM_ID,
  makeDraftMergeSection,
} from "../../model/lead-form/draft/lead-form-draft-merge-test-fixtures";
import { UnsavedEditsPanel } from "./unsaved-edits-panel";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
const routerPush = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: routerPush }) }));

beforeEach(() => vi.clearAllMocks());

const section = makeDraftMergeSection();

function handle(patch: Partial<UnsavedEditsHandle> = {}): UnsavedEditsHandle {
  const local = {
    ...section,
    items: section.items.map((item) =>
      item.id === CURRENT_ITEM_ID
        ? {
            ...item,
            text: "Typed here",
            workflowStatus: "paused" as const,
            pausedReason: "No access",
          }
        : item,
    ),
  };
  return {
    section,
    entries: editsSince(section, local).map((edit) => ({
      edit,
      origin: "changed",
      canRestore: true,
    })),
    reload: "done",
    restore: vi.fn(),
    loadAgain: vi.fn(),
    close: vi.fn(),
    ...patch,
  };
}

describe("the list of unsaved edits", () => {
  it("copies the text and the changed fields of one edit", async () => {
    const user = userEvent.setup();
    render(<UnsavedEditsPanel unsaved={handle()} />);

    await user.click(screen.getByRole("button", { name: "Copy the edit: Typed here" }));

    const copied = await navigator.clipboard.readText();
    expect(copied).toContain("Typed here");
    expect(copied).toContain("Status: Paused");
    expect(copied).toContain("Reason for the pause: No access");
    expect(toast.success).toHaveBeenCalledWith("Edit copied");
  });

  it("says that copying failed and leaves the text on screen", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    render(<UnsavedEditsPanel unsaved={handle()} />);

    await user.click(screen.getByRole("button", { name: "Copy the edit: Typed here" }));

    expect(toast.error).toHaveBeenCalledWith(
      "Could not copy. Select the text and copy it yourself.",
    );
    expect(screen.getByText("Typed here")).toBeInTheDocument();
  });

  it("applies one edit again, keeps the focus in the list, and closes", async () => {
    const user = userEvent.setup();
    const unsaved = handle();
    render(<UnsavedEditsPanel unsaved={unsaved} />);

    await user.click(screen.getByRole("button", { name: "Apply again: Typed here" }));
    expect(unsaved.restore).toHaveBeenCalledWith(unsaved.entries[0]?.edit);
    expect(screen.getByRole("heading", { name: "1 edit is not in the report" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Close the list" }));
    expect(unsaved.close).toHaveBeenCalledOnce();
  });

  it("offers only a copy when the new version has no place for the edit", () => {
    const { entries } = handle();
    render(
      <UnsavedEditsPanel
        unsaved={handle({ entries: entries.map((entry) => ({ ...entry, canRestore: false })) })}
      />,
    );

    expect(screen.queryByRole("button", { name: /^Apply again/ })).toBeNull();
    expect(screen.getByRole("listitem")).toHaveTextContent("cannot be applied to the new version");
  });

  it("loads the section again after a failed reload", async () => {
    const user = userEvent.setup();
    const { entries } = handle();
    const unsaved = handle({
      reload: "failed",
      entries: entries.map((entry) => ({ ...entry, canRestore: false })),
    });
    render(<UnsavedEditsPanel unsaved={unsaved} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Do not refresh the page");
    expect(screen.queryByText(/cannot be applied/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Load again" }));
    expect(unsaved.loadAgain).toHaveBeenCalledOnce();
  });

  it("asks once before a link drops the list and keeps it on stay", async () => {
    const user = userEvent.setup();
    render(
      <>
        <a href="/reports">Reports</a>
        <UnsavedEditsPanel unsaved={handle()} />
        <UnsavedEditsPanel unsaved={handle()} />
      </>,
    );

    await user.click(screen.getByRole("link", { name: "Reports" }));
    const dialogs = await screen.findAllByRole("alertdialog", { name: "Leave without saving?" });
    expect(dialogs).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Stay" }));

    expect(routerPush).not.toHaveBeenCalled();
    expect(screen.getAllByRole("heading", { name: "1 edit is not in the report" })).toHaveLength(2);
  });

  it("leaves for the other page once that is confirmed", async () => {
    const user = userEvent.setup();
    render(
      <>
        <a href="/reports">Reports</a>
        <UnsavedEditsPanel unsaved={handle()} />
      </>,
    );

    await user.click(screen.getByRole("link", { name: "Reports" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("The listed edits");
    await user.click(screen.getByRole("button", { name: "Leave without saving" }));

    expect(routerPush).toHaveBeenCalledWith("/reports");
  });

  it("does not ask for another view of the same report or with an empty list", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/reporter/report/r1");
    const stayInTest = (event: { preventDefault: () => void }) => {
      event.preventDefault();
    };
    const { rerender } = render(
      <>
        <a href="/reporter/report/r1?mode=slides" onClick={stayInTest}>
          Slides
        </a>
        <UnsavedEditsPanel unsaved={handle()} />
      </>,
    );

    await user.click(screen.getByRole("link", { name: "Slides" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();

    rerender(
      <>
        <a href="/reports" onClick={stayInTest}>
          Reports
        </a>
        <UnsavedEditsPanel unsaved={handle({ entries: [] })} />
      </>,
    );
    await user.click(screen.getByRole("link", { name: "Reports" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("speaks Russian too", () => {
    render(
      <I18nProvider initialLocale="ru">
        <UnsavedEditsPanel unsaved={handle()} />
      </I18nProvider>,
    );

    const list = screen.getByRole("region", { name: "1 правка не вошла в отчёт" });
    expect(within(list).getByRole("button", { name: "Применить снова: Typed here" })).toBeVisible();
    expect(list).toHaveTextContent("Причина паузы:No access");
  });
});

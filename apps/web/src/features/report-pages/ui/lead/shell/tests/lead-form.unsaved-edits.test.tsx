import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type JSX, useState } from "react";
import { toast } from "sonner";
import { beforeEach, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { openMoveMenu, pollUntil, REPORT_ID, Wrapper } from "./lead-status-overview.fixtures";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn() }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => vi.clearAllMocks());

type Items = ReportSectionReadModel["items"];

// The other tab saved first: the first write is refused, later ones are kept.
function staleOnce() {
  return (
    vi
      .fn((input: unknown, current: ReportSectionReadModel) => {
        const draft = input as { readonly version: number; readonly items: Items };
        return Promise.resolve({ ...current, version: draft.version + 1, items: draft.items });
      })
      // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
      .mockImplementationOnce((_input, current) => {
        const conflict = new TRPCClientError("stale version");
        return Promise.reject(
          Object.defineProperties(conflict, {
            data: { value: { httpStatus: 409, code: "CONFLICT" } },
            serverSection: {
              value: {
                ...current,
                version: current.version + 1,
                items: current.items.map((item) =>
                  item.text === "Current work" ? { ...item, text: "Saved in the other tab" } : item,
                ),
              },
            },
          }),
        );
      })
  );
}

function ReportPage(): JSX.Element {
  const [mode, setMode] = useState<"overview" | "edit">("overview");
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMode(mode === "overview" ? "edit" : "overview");
        }}
      >
        Switch view
      </button>
      <LeadForm reportId={REPORT_ID} mode={mode} />
    </>
  );
}

async function moveAndAutosave(): Promise<void> {
  const move = await openMoveMenu("Current work", "next week");
  vi.useFakeTimers();
  try {
    fireEvent.click(move);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    await act(() => vi.advanceTimersByTimeAsync(0));
  } finally {
    vi.useRealTimers();
  }
}

const unsavedEdits = () =>
  pollUntil(() => screen.getByRole("region", { name: "1 edit is not in the report" }));

it("keeps a refused move in both views and applies it over the newer version", async () => {
  const saveDraft = staleOnce();
  render(
    <Wrapper saveDraft={saveDraft}>
      <ReportPage />
    </Wrapper>,
  );
  await moveAndAutosave();
  await unsavedEdits();

  await userEvent.click(screen.getByRole("button", { name: "Switch view" }));
  const listed = await unsavedEdits();
  await userEvent.click(
    await within(listed).findByRole("button", { name: "Apply again: Current work" }),
  );

  await pollUntil(() => {
    expect(screen.queryByRole("region", { name: /not in the report/ })).toBeNull();
  });
  await vi.waitFor(
    () => {
      expect(saveDraft).toHaveBeenCalledTimes(2);
    },
    { timeout: 7000 },
  );
  const sent = saveDraft.mock.calls[1]?.[0] as { version: number; items: Items };
  expect(sent.version).toBe(2);
  expect(sent.items).toContainEqual(
    expect.objectContaining({ text: "Saved in the other tab", type: "next" }),
  );
}, 20_000);

it("keeps the list on the screen of a failed reload", async () => {
  const reads = { fail: false };
  const refused = staleOnce();
  const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
    reads.fail = true;
    return refused(input, current);
  });
  render(
    <Wrapper saveDraft={saveDraft} failForm={() => reads.fail}>
      <ReportPage />
    </Wrapper>,
  );
  await moveAndAutosave();

  const listed = await unsavedEdits();
  expect(within(listed).getByRole("alert")).toHaveTextContent("Do not refresh the page");
  // The failed read reports itself; the conflict adds no message of its own.
  expect(toast.error).not.toHaveBeenCalledWith(expect.stringContaining("changed elsewhere"));

  reads.fail = false;
  await userEvent.click(within(listed).getByRole("button", { name: "Load again" }));
  expect(
    await within(await unsavedEdits()).findByRole("button", {
      name: "Apply again: Current work",
    }),
  ).toBeInTheDocument();
}, 20_000);

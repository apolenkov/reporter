import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createTranslatorFor } from "../../../../i18n/translate";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { computePeriodEndError } from "../periods-action-icon-row/periods-tab-dialog-helpers";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]): void => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]): void => {
      toastError(...args);
    },
    info: () => undefined,
  },
}));

import {
  makeRow,
  openRow,
  publishedFresh,
  publishedStale,
  renderTab,
} from "./periods-tab.test-harness";

const fieldError = (id: string) => document.getElementById(`${id}-error`);

type CloseWay = "Cancel" | "Escape" | "backdrop";

const closeDialog = async (user: ReturnType<typeof userEvent.setup>, way: CloseWay) => {
  if (way === "Cancel") await user.click(screen.getByRole("button", { name: "Cancel" }));
  else if (way === "Escape") await user.keyboard("{Escape}");
  else await user.click(screen.getByTestId("periods-create-dialog"));
};

describe("PeriodsTab — «Edit period» dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("marks period end as required in edit mode in label, native, and ARIA semantics", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByTestId(`action-edit-${openRow.id}`));

    const endInput = screen.getByTestId<HTMLInputElement>("periods-create-end");
    const endLabel = document.querySelector('label[for="period-end"]');
    // The shared field draws the star with CSS, so it stays out of the accessible name.
    expect(endLabel).toHaveClass("after:content-['_*'_/_'']");
    expect(endInput).toHaveAccessibleName("Period end");
    expect(endLabel).not.toHaveTextContent("(optional)");
    expect(endInput).toBeRequired();
    expect(endInput).toHaveAttribute("aria-required", "true");
  });

  it("every row state exposes an Edit icon (unconditional)", async () => {
    renderTab();
    await waitFor(() => {
      expect(screen.getByTestId(`action-edit-${openRow.id}`)).toBeInTheDocument();
    });
    expect(screen.getByTestId(`action-edit-${publishedFresh.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`action-edit-${publishedStale.id}`)).toBeInTheDocument();
  });

  it("clicking Edit opens the dialog in edit-mode prefilled from the row", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByTestId(`action-edit-${publishedFresh.id}`));

    expect(screen.getByTestId("periods-create-dialog")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: /edit period/i })).toBeInTheDocument();
    // Start input prefilled from the row's periodStart (2026-05-04 UTC).
    const startInput = screen.getByTestId<HTMLInputElement>("periods-create-start");
    expect(startInput.value).toBe("2026-05-04");
    // End input prefilled from the row's periodEnd (2026-05-10 UTC).
    const endInput = screen.getByTestId<HTMLInputElement>("periods-create-end");
    expect(endInput.value).toBe("2026-05-10");
  });

  it("keeps the dialog actions outside the scrolling body on short viewports", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByTestId(`action-edit-${publishedFresh.id}`));

    const dialog = screen.getByRole("dialog");
    const body = dialog.querySelector('[data-slot="dialog-body"]');
    expect(dialog).toHaveClass("max-h-[calc(100dvh-2rem)]");
    expect(body).toHaveClass("overflow-y-auto");
    expect(body).not.toContainElement(screen.getByTestId("periods-create-submit"));
    expect(dialog).toContainElement(screen.getByTestId("periods-create-submit"));
  });

  it("submitting the edit dialog calls updatePeriodManual with reportId + changed fields", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();

    await user.click(await screen.findByTestId(`action-edit-${publishedFresh.id}`));

    // Change the label only and keep the edited row identity in the payload.
    const labelInput = screen.getByTestId("periods-create-label");
    await user.type(labelInput, "Q2 close");

    await user.click(screen.getByTestId("periods-create-submit"));

    const updatePeriodManualEntry = expectDefined(captured["admin.updatePeriodManual"]);
    await waitFor(() => {
      expect(updatePeriodManualEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    const payload = updatePeriodManualEntry.mutationFn.mock.calls[0]?.[0] as {
      reportId: string;
      weekLabel?: string | null;
    };
    expect(payload.reportId).toBe(publishedFresh.id);
    expect(payload.weekLabel).toBe("Q2 close");
  });

  it("clearing the end date in edit mode is a loud error, never a silent keep-old", async () => {
    // Unlike the deadline (ruling F16), a period must end: an emptied
    // periodEnd blocks submit instead of silently omitting the field.
    const user = userEvent.setup();
    const { captured } = renderTab();

    await user.click(await screen.findByTestId(`action-edit-${openRow.id}`));
    await user.clear(screen.getByTestId("periods-create-end"));

    expect(fieldError("period-end")).toHaveTextContent(
      "End date is required when editing a period.",
    );
    expect(screen.getByTestId("periods-create-submit")).toBeDisabled();
    expect(expectDefined(captured["admin.updatePeriodManual"]).mutationFn).not.toHaveBeenCalled();
  });

  it("clearing the deadline in edit mode is an explicit clear: hint shown, payload carries null", async () => {
    // Ruling F16 (allow-deadline-explicit-clear): an emptied deadline field
    // is a legal deletion, not a validation error.
    const user = userEvent.setup();
    const { captured } = renderTab();

    await user.click(await screen.findByTestId(`action-edit-${openRow.id}`));
    await user.clear(screen.getByTestId("periods-create-deadline"));

    expect(screen.getByTestId("periods-deadline-hint")).toHaveTextContent(
      "No deadline: reminders and auto-publish will not run for this period.",
    );
    expect(fieldError("period-deadline")).toBeNull();
    const submit = screen.getByTestId("periods-create-submit");
    expect(submit).toBeEnabled();

    await user.click(submit);

    const updatePeriodManualEntry = expectDefined(captured["admin.updatePeriodManual"]);
    await waitFor(() => {
      expect(updatePeriodManualEntry.mutationFn).toHaveBeenCalledTimes(1);
    });
    const payload = updatePeriodManualEntry.mutationFn.mock.calls[0]?.[0] as {
      reportId: string;
      deadline?: Date | null;
    };
    expect(payload.reportId).toBe(openRow.id);
    expect(payload.deadline).toBeNull();
  });

  it("edit dialog submit button reads «Save» (not «Create») in edit-mode", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByTestId(`action-edit-${publishedFresh.id}`));

    expect(screen.getByTestId("periods-create-submit")).toHaveTextContent(/save/i);
    expect(screen.getByTestId("periods-create-submit")).not.toHaveTextContent(/create/i);
  });
});

describe("PeriodsTab — unsaved period dialog input", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["new", "Cancel", "periods-new-button"],
    ["new", "Escape", "periods-new-button"],
    ["new", "backdrop", "periods-new-button"],
    ["existing", "Cancel", `action-edit-${publishedFresh.id}`],
    ["existing", "Escape", `action-edit-${publishedFresh.id}`],
    ["existing", "backdrop", `action-edit-${publishedFresh.id}`],
  ] as const)(
    "asks in the %s period before %s drops changed fields and keeps them on Keep editing",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    async (_period, way, opener) => {
      const user = userEvent.setup();
      renderTab();
      await user.click(await screen.findByTestId(opener));
      const label = screen.getByTestId<HTMLInputElement>("periods-create-label");
      await user.clear(label);
      await user.type(label, "Q3 close");

      await closeDialog(user, way);

      const confirmation = await screen.findByRole("alertdialog", {
        name: "Discard changes?",
      });
      await user.click(within(confirmation).getByRole("button", { name: "Keep editing" }));
      expect(screen.getByTestId("periods-create-label")).toHaveValue("Q3 close");

      await closeDialog(user, way);
      const discard = await screen.findByRole("alertdialog", { name: "Discard changes?" });
      await user.click(within(discard).getByRole("button", { name: "Discard" }));
      await waitFor(() => {
        expect(screen.queryByTestId("periods-create-dialog")).not.toBeInTheDocument();
      });
    },
  );

  it("closes an untouched period dialog without asking", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByTestId("periods-new-button"));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId("periods-create-dialog")).not.toBeInTheDocument();
    });
  });
});

describe("PeriodsTab — «Add period» dialog period-end semantics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps period end optional in create mode in label, native, and ARIA semantics", async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByTestId("periods-new-button"));

    const endInput = screen.getByTestId<HTMLInputElement>("periods-create-end");
    const endLabel = document.querySelector('label[for="period-end"]');
    // The mark stands beside the label and stays out of the field's name.
    expect(endInput).toHaveAccessibleName("Period end");
    expect(endLabel?.parentElement).toHaveTextContent("Period end (optional)");
    const deadline = screen.getByTestId("periods-create-deadline");
    expect(deadline).toHaveAccessibleName(/^Deadline \([^)]+\)$/);
    expect(screen.getByTestId("periods-create-label")).toHaveAccessibleName("Period label");
    expect(endInput).not.toBeRequired();
    expect(endInput).toHaveAttribute("aria-required", "false");
  });
});

describe.each([
  {
    mode: "create",
    mutation: "admin.createPeriodManual",
    triggerTestId: "periods-new-button",
    pendingLabel: "Creating…",
  },
  {
    mode: "edit",
    mutation: "admin.updatePeriodManual",
    triggerTestId: `action-edit-${openRow.id}`,
    pendingLabel: "Saving…",
  },
] as const)("PeriodsTab — $mode pending draft", (scenario) => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks a reversed range and submits an ordered same-day range after correction", async () => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const mutation = expectDefined(captured[scenario.mutation]);
    await user.click(await screen.findByTestId(scenario.triggerTestId));
    const start = screen.getByTestId<HTMLInputElement>("periods-create-start");
    const end = screen.getByTestId<HTMLInputElement>("periods-create-end");
    const submit = screen.getByTestId("periods-create-submit");

    fireEvent.change(start, { target: { value: "2026-05-12" } });
    fireEvent.change(end, { target: { value: "2026-05-11" } });
    await user.clear(screen.getByTestId("periods-create-deadline"));

    expect(start.value).toBe("2026-05-12");
    expect(end.value).toBe("2026-05-11");
    expect(submit).toBeDisabled();
    expect(fieldError("period-end")).toHaveTextContent("End date cannot be before period start.");
    expect(end).toHaveAttribute("aria-invalid", "true");
    expect(end).toHaveAttribute("aria-describedby", "period-end-error");
    await user.click(submit);
    expect(mutation.mutationFn).not.toHaveBeenCalled();

    fireEvent.change(end, { target: { value: "2026-05-12" } });
    expect(fieldError("period-end")).not.toBeInTheDocument();
    expect(submit).toBeEnabled();
    await user.click(submit);
    await waitFor(() => {
      expect(mutation.mutationFn).toHaveBeenCalledOnce();
    });
    expect(mutation.mutationFn.mock.calls[0]?.[0]).toMatchObject({
      periodStart: new Date("2026-05-12T00:00:00.000Z"),
      periodEnd: new Date("2026-05-12T23:59:59.999Z"),
      ...(scenario.mode === "edit" ? { deadline: null } : {}),
    });
  });

  it.each([
    {
      field: "periods-create-start",
      error: "period-start",
      message: "Enter a valid period start.",
    },
    {
      field: "periods-create-end",
      error: "period-end",
      message: "Enter a valid period end.",
    },
  ])("blocks an unparsable $field until corrected", async (field) => {
    const user = userEvent.setup();
    const { captured } = renderTab();
    const mutation = expectDefined(captured[scenario.mutation]);
    await user.click(await screen.findByTestId(scenario.triggerTestId));
    fireEvent.change(screen.getByTestId("periods-create-start"), {
      target: { value: "2026-05-12" },
    });
    fireEvent.change(screen.getByTestId("periods-create-end"), {
      target: { value: "2026-05-12" },
    });
    await user.clear(screen.getByTestId("periods-create-deadline"));
    const input = screen.getByTestId(field.field);
    const submit = screen.getByTestId("periods-create-submit");

    fireEvent.change(input, { target: { value: "999999-12-31" } });
    expect(input).toHaveValue("999999-12-31");
    expect(submit).toBeDisabled();
    expect(fieldError(field.error)).toHaveTextContent(field.message);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(field.message);
    await user.click(submit);
    expect(mutation.mutationFn).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "2026-05-12" } });
    expect(fieldError(field.error)).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(submit).toBeEnabled();
    await user.click(submit);
    await waitFor(() => {
      expect(mutation.mutationFn).toHaveBeenCalledOnce();
    });
    expect(mutation.mutationFn.mock.calls[0]?.[0]).toMatchObject({
      periodStart: new Date("2026-05-12T00:00:00.000Z"),
      periodEnd: new Date("2026-05-12T23:59:59.999Z"),
      ...(scenario.mode === "edit" ? { deadline: null } : {}),
    });
  });

  it.each(["success", "failure"] as const)(
    "locks the submitted draft until %s settles",
    async (outcome) => {
      const user = userEvent.setup();
      const { captured } = renderTab();
      const mutation = expectDefined(captured[scenario.mutation]);
      const pending = Promise.withResolvers<unknown>();
      mutation.mutationFn.mockReturnValueOnce(pending.promise);

      await user.click(await screen.findByTestId(scenario.triggerTestId));
      const labelInput = screen.getByTestId("periods-create-label");
      await user.type(labelInput, "Submitted label");
      await user.click(screen.getByTestId("periods-create-submit"));

      await waitFor(() => {
        expect(mutation.mutationFn).toHaveBeenCalledTimes(1);
      });
      expect(mutation.mutationFn.mock.calls[0]?.[0]).toMatchObject({
        weekLabel: "Submitted label",
      });

      for (const testId of [
        "periods-create-start",
        "periods-create-end",
        "periods-create-deadline",
        "periods-create-label",
      ]) {
        expect(screen.getByTestId(testId)).toBeDisabled();
      }
      expect(screen.getByTestId("periods-create-cancel")).toBeDisabled();
      expect(screen.getByRole("button", { name: scenario.pendingLabel })).toBeDisabled();

      await user.type(labelInput, " ignored");
      await user.click(screen.getByRole("button", { name: scenario.pendingLabel }));
      expect(labelInput).toHaveValue("Submitted label");
      expect(mutation.mutationFn).toHaveBeenCalledTimes(1);

      await act(async () => {
        if (outcome === "success") pending.resolve(undefined);
        else pending.reject(new Error("Save failed"));
        await pending.promise.catch(() => undefined);
      });

      if (outcome === "success") {
        await waitFor(() => {
          expect(screen.queryByTestId("periods-create-dialog")).not.toBeInTheDocument();
        });
        return;
      }

      await waitFor(() => {
        expect(labelInput).toBeEnabled();
      });
      expect(screen.getByTestId("periods-create-dialog")).toBeInTheDocument();
      expect(labelInput).toHaveValue("Submitted label");
      await user.type(labelInput, " retry");
      expect(labelInput).toHaveValue("Submitted label retry");
    },
  );
});

it("shows an inclusive period overlap before saving", async () => {
  renderTab({ active: [openRow] });
  await userEvent.click(await screen.findByTestId("periods-new-button"));
  const start = screen.getByTestId("periods-create-start");
  expect(
    start.closest('[data-slot="dialog-body"]')?.querySelector('[data-slot="dialog-description"]'),
  ).toBeTruthy();
  start.focus();
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
  fireEvent.change(start, { target: { value: "2026-05-10" } });
  fireEvent.change(screen.getByTestId("periods-create-end"), { target: { value: "2026-05-15" } });
  expect(scroll.mock.contexts).toContain(fieldError("period-end")?.closest('[data-slot="field"]'));
  expect(start).toHaveFocus();
  scroll.mockRestore();
  expect(fieldError("period-end")).toHaveTextContent(
    "A period already exists for these dates: May 4–10, 2026.",
  );
  expect(screen.getByTestId("periods-create-submit")).toBeDisabled();
  fireEvent.change(start, { target: { value: "2026-05-11" } });
  expect(screen.queryByText("A period already exists for these dates: May 4–10, 2026.")).toBeNull();
});

it("uses the configured length for a scheduled period", async () => {
  const scheduled = makeRow({ periodState: "scheduled" });
  renderTab({ active: [scheduled, publishedFresh], periodLengthDays: 3 });
  await userEvent.click(await screen.findByTestId("periods-new-button"));
  const start = screen.getByTestId("periods-create-start");
  fireEvent.change(start, { target: { value: "2026-05-02" } });
  expect(fieldError("period-end")).toHaveTextContent(
    "A period already exists for these dates: May 4–10, 2026.",
  );
  fireEvent.change(start, { target: { value: "2026-05-01" } });
  expect(fieldError("period-end")).toBeNull();
});

it("allows a new period over published dates", async () => {
  renderTab({ active: [publishedFresh] });
  await userEvent.click(await screen.findByTestId("periods-new-button"));
  fireEvent.change(screen.getByTestId("periods-create-start"), { target: { value: "2026-05-05" } });
  fireEvent.change(screen.getByTestId("periods-create-end"), { target: { value: "2026-05-06" } });
  expect(screen.getByTestId("periods-create-submit")).toBeEnabled();
});

it("formats the conflicting period in Russian", () => {
  const range = formatPeriodRangeWithYear(openRow.periodStart, openRow.periodEnd, "ru");
  expect(
    computePeriodEndError(
      { periodStart: "2026-05-10", periodEnd: "2026-05-15" },
      { mode: "create", existing: [openRow], locale: "ru" },
      createTranslatorFor("ru", "adminPeriod"),
    ),
  ).toBe(`Период на эти даты уже есть: ${range}.`);
});

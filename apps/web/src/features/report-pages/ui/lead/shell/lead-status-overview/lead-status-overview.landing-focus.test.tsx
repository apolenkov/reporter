import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { resetLandingEntryFocus } from "../retained-record-copy-form/use-landing-entry-focus";
import {
  expectReadOnlyReasonWithoutVisibleDuplicate,
  pollUntil,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const THIS_WEEK_ENTRY = /^Add what happened — .+, This week$/;
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
  resetLandingEntryFocus();
  (document.activeElement as HTMLElement | null)?.blur();
});

it("lands an editable report with the first This week entry line focused and units expanded", async () => {
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const [first] = await screen.findAllByRole("textbox", {
    name: THIS_WEEK_ENTRY,
  });
  await pollUntil(() => {
    expect(first).toHaveFocus();
  });
  expect(screen.getAllByRole("button", { name: /^Collapse / })).not.toHaveLength(0);
  expect(screen.queryAllByRole("button", { name: /^Expand / })).toHaveLength(0);
});

it("keeps the page at its top when the first entry line is below the screen", async () => {
  const rect = vi
    .spyOn(HTMLTextAreaElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, window.innerHeight, 300, 44));
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findAllByRole("textbox", { name: THIS_WEEK_ENTRY });
  await pollUntil(() => {
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });
  rect.mockRestore();
});

it("keeps focus on the heading when the pinned phone bar covers part of the first entry", async () => {
  const style = document.createElement("style");
  style.textContent = ".lead-week-actions { position: fixed; }";
  document.head.append(style);
  const barTop = window.innerHeight - 60;
  const rect = vi
    .spyOn(HTMLTextAreaElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, barTop - 10, 300, 44));
  const bar = vi
    .spyOn(HTMLDivElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, barTop, 360, 60));
  try {
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await screen.findAllByRole("textbox", { name: THIS_WEEK_ENTRY });
    await pollUntil(() => {
      expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    });
  } finally {
    rect.mockRestore();
    bar.mockRestore();
    style.remove();
  }
});

it("keeps focus on the page heading and the read-only reason available without a visible duplicate in a submitted report", async () => {
  render(
    <Wrapper submitted>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByTestId("lead-report-status-line")).toHaveTextContent("Submitted");
  expectReadOnlyReasonWithoutVisibleDuplicate();
  expect(screen.queryByRole("textbox", { name: THIS_WEEK_ENTRY })).toBeNull();
  await pollUntil(() => {
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });
});

it("does not take focus from a control the user already focused", async () => {
  render(
    <>
      <button type="button">Elsewhere</button>
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </>,
  );
  const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
  elsewhere.focus();
  await screen.findAllByRole("textbox", { name: THIS_WEEK_ENTRY });
  await settle();
  expect(elsewhere).toHaveFocus();
});

it("leaves the skip-link target focused", async () => {
  render(
    <main id="main-content" tabIndex={-1}>
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </main>,
  );
  const main = document.getElementById("main-content");
  main?.focus();
  await screen.findAllByRole("textbox", { name: THIS_WEEK_ENTRY });
  await settle();
  expect(main).toHaveFocus();
});

it("does not refocus when the overview remounts after the landing", async () => {
  const first = render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const [entry] = await screen.findAllByRole("textbox", {
    name: THIS_WEEK_ENTRY,
  });
  await pollUntil(() => {
    expect(entry).toHaveFocus();
  });
  first.unmount();
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findAllByRole("textbox", { name: THIS_WEEK_ENTRY });
  await settle();
  expect(document.activeElement).toBe(document.body);
});

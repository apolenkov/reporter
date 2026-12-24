import { act, render } from "@testing-library/react";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useEffect } from "react";
import { type Mock, vi } from "vitest";

import { UnsavedEditsScopeProvider } from "../../../ui/unsaved-edits/unsaved-edits-scope-provider";
import {
  LeadFormWriteError,
  type LeadFormWritePort,
} from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { createInMemoryLeadFormWriteAdapter } from "../../lead-form/lead-form-write-port/lead-form-write-port.in-memory";
import {
  type LeadFormDraftCore,
  useLeadFormDraftCore,
} from "../../lead-form/use-lead-form-draft-core/use-lead-form-draft-core";

interface DeliveredView {
  readonly section: ReportSectionReadModel;
  readonly readOnly?: boolean;
  /** A new view remounts the draft hooks under the same report page. */
  readonly view?: string;
}

export interface TabHarness {
  readonly core: () => LeadFormDraftCore;
  readonly saveDraft: Mock<LeadFormWritePort["saveDraft"]>;
  readonly refetchSection: Mock<() => Promise<unknown>>;
  /** Brings a section to the tab and lets a reload it causes settle. */
  readonly deliver: (next: DeliveredView) => Promise<void>;
}

function createRefusingPort() {
  const saveDraft = vi
    .fn<LeadFormWritePort["saveDraft"]>()
    .mockRejectedValue(new LeadFormWriteError("conflict", "stale version"));
  const writePort = createInMemoryLeadFormWriteAdapter({
    saveDraft,
    submit: () => Promise.reject(new Error("Unexpected submit")),
  });
  return { saveDraft, writePort };
}

interface DraftProbeProps extends Omit<DeliveredView, "view"> {
  readonly writePort: LeadFormWritePort;
  readonly refetchSection: () => Promise<unknown>;
  readonly onCore: (core: LeadFormDraftCore) => void;
}

function DraftProbe({
  section,
  readOnly = false,
  writePort,
  refetchSection,
  onCore,
}: DraftProbeProps) {
  const core = useLeadFormDraftCore({
    writePort,
    generation: `${section.reportId}:${section.reportSectionId}`,
    serverSection: section,
    sectionIdForActions: section.reportSectionId,
    serverReadOnly: readOnly,
    refetchSection,
  });
  useEffect(() => {
    onCore(core);
  });
  return null;
}

/** One open tab of the lead form; every save is refused as stale by default. */
export function openTab(initial: ReportSectionReadModel): TabHarness {
  const { saveDraft, writePort } = createRefusingPort();
  const refetchSection = vi.fn<() => Promise<unknown>>().mockResolvedValue(undefined);
  const seen: LeadFormDraftCore[] = [];
  const probe = { writePort, refetchSection, onCore: (core: LeadFormDraftCore) => seen.push(core) };
  const page = ({ view = "overview", ...props }: DeliveredView) => (
    <UnsavedEditsScopeProvider>
      <DraftProbe key={view} {...props} {...probe} />
    </UnsavedEditsScopeProvider>
  );
  const { rerender } = render(page({ section: initial }));
  return {
    core: () => {
      const core = seen.at(-1);
      if (!core) throw new Error("the draft is not mounted");
      return core;
    },
    saveDraft,
    refetchSection,
    deliver: async (next) => {
      rerender(page(next));
      await act(() => Promise.resolve());
    },
  };
}

/** Saves the draft and lets a refusal and its reload settle. */
export async function save(tab: TabHarness): Promise<void> {
  await act(async () => {
    await tab.core().save();
  });
}

type Item = ReportSectionReadModel["items"][number];

export function editItem(tab: TabHarness, itemId: string, patch: Partial<Item>): void {
  act(() => {
    tab.core().apply({ kind: "item-patch", itemId, patch });
  });
}

/** The next version of the section, with one item changed in another tab. */
export function withItem(
  section: ReportSectionReadModel,
  itemId: string,
  patch: Partial<Item>,
): ReportSectionReadModel {
  return {
    ...section,
    version: section.version + 1,
    items: section.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
  };
}

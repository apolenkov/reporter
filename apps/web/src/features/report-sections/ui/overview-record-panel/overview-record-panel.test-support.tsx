import { render } from "@testing-library/react";
import type { SetStateAction } from "react";
import type { Mock } from "vitest";
import { vi } from "vitest";

import type { ItemStatus } from "../../model/item-status/item-status";
import type { RecordParent } from "../../model/lead-submit-readiness/record-parent";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { KanbanItem } from "../../model/status-overview-next-step/types";
import { resolveInitialItem } from "../item-card-status-icons/item-edit-dialog-helpers";
import type { ItemEditDraftFields } from "../item-edit-dialog/item-edit-draft-store";
import { createItemEditDraftStore } from "../item-edit-dialog/item-edit-draft-store";
import { OverviewRecordContext } from "../overview-record-context/overview-record-context";
import {
  item,
  projection,
} from "../status-overview-inline-item-editor/status-overview-item-icons.test-support";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";

interface SetupPanelResult {
  save: Mock;
  close: Mock;
  remove: Mock;
  store: {
    initial: KanbanItem;
    baseline: ItemEditDraftFields;
    isCreate: boolean;
    isDirty: (snapshot?: ItemEditDraftFields, reference?: ItemEditDraftFields) => boolean;
    getSnapshot: () => ItemEditDraftFields;
    isStatusChosen: () => boolean;
    restoreSnapshot: (snapshot: ItemEditDraftFields, statusChosen: boolean) => void;
    subscribe: (listener: () => void) => () => void;
    setters: {
      setText: (value: SetStateAction<string>) => void;
      setNextStepText: (value: SetStateAction<string>) => void;
      setStatus: (value: SetStateAction<ItemStatus>) => void;
      setPausedReason: (value: SetStateAction<string>) => void;
      setParent: (value: SetStateAction<RecordParent>) => void;
      setPriorityRank: (value: SetStateAction<number | null>) => void;
      setStageNames: (value: SetStateAction<string[]>) => void;
    };
  };
  move: Mock;
}
function seedRecordStore(stageNames: string[]) {
  return createItemEditDraftStore({
    item: {
      ...resolveInitialItem({
        item: null,
        week: "current",
        seedProduct: {
          id: "product-1",
          name: "Payments",
          stages: [],
          overallStatus: "on-track",
        },
        currentUserName: undefined,
      }),
      text: "Original text",
      nextStepText: "Draft plan",
      stageNames,
    },
    activities: [],
    products: [],
    week: "current",
  });
}

interface SetupPanelOptions {
  record?: StatusOverviewItem;
  owned?: string[];
  weeklyId?: string;
  selected?: string[];
  pending?: boolean;
  error?: string;
  occupied?: boolean;
}

function renderPanel(
  record: StatusOverviewItem,
  { save, close, remove, store, move }: SetupPanelResult,
  options: SetupPanelOptions,
): void {
  const active = {
    id: "item-1",
    isUnstaged: (id: string) => id === options.weeklyId,
    source: record.source,
    store,
    save,
    close,
    details: vi.fn(),
    remove,
    move,
    pending: options.pending ?? false,
    error: options.error ?? null,
  };
  render(
    <OverviewRecordContext.Provider value={{ active, submitted: false }}>
      <StatusOverviewItemPreview
        item={record}
        ownedStages={options.owned ?? ["Development", "Testing"]}
        occupied={options.occupied ?? false}
        onEditItem={vi.fn()}
      />
    </OverviewRecordContext.Provider>,
  );
}

export function setupPanel(step = false, options: SetupPanelOptions = {}): SetupPanelResult {
  const record = options.record ?? (step ? projection : item);
  const move = vi.fn();
  const store = seedRecordStore(options.selected ?? ["Development"]);
  const save = vi.fn(),
    close = vi.fn(),
    remove = vi.fn();
  const panel = { save, close, remove, store, move };
  renderPanel(record, panel, options);
  return panel;
}

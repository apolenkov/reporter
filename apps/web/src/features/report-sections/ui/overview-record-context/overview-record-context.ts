"use client";

import type { ReactNode, RefObject } from "react";
import { createContext } from "react";

import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ItemEditDraftStore } from "../item-edit-dialog/item-edit-draft-store";

export const OverviewUnitCollapsed = createContext(false);
export const OverviewVisibleWeek = createContext<string | null>(null);
/** The next week already holds this record's step: it is edited there. */
export const NextStepTaken = createContext(false);
/** Keep the record tools in the same row as the live parent name, including long names. */
export const RecordHeaderActions = createContext<ReactNode>(null);

/**
 * Entry texts of the Overview already on screen, keyed by
 * `weekEntryTextsKey(kind, id, week)` and normalized. The create guard compares
 * a new entry against it; outside a rendered Overview (a detached dialog, say)
 * there is nothing to compare against and the guard stays out of the way.
 */
export const OverviewWeekEntryTexts = createContext<ReadonlyMap<string, readonly string[]> | null>(
  null,
);

export interface ActiveRecordEditor {
  readonly isUnstaged?: (id: string) => boolean;
  readonly id: string;
  readonly stableId?: string | null;
  readonly source: StatusOverviewItem["source"];
  readonly store: ItemEditDraftStore;
  readonly failed?: boolean;
  readonly published?: boolean;
  readonly detailsOpen?: boolean;
  readonly fields?: ReactNode;
  readonly collapse?: () => void;
  readonly pending: boolean;
  readonly error: string | null;
  readonly close: () => void;
  readonly discard?: () => void;
  readonly leave?: () => void;
  readonly save: () => void;
  readonly details: (origin: HTMLElement) => void;
  readonly remove?: (step: boolean) => void;
  readonly move?: () => void;
}
export const OverviewRecordContext = createContext<{
  readonly blockingIssues?: readonly { readonly overviewFocus?: string | undefined }[] | undefined;
  readonly onReasonDraft?: (
    id: string,
    issue: { label: string; overviewFocus: string } | null,
  ) => void;
  readonly active: ActiveRecordEditor | null;
  readonly submitted: boolean;
  readonly removeItem?: ((item: StatusOverviewItem) => (() => void) | undefined) | undefined;
  readonly deleteRecord?: ((kind: "risk" | "decision", stableId: string) => void) | undefined;
  readonly editRecord?: ((kind: "risk" | "decision", stableId: string) => void) | undefined;
}>({ active: null, submitted: false });

export interface PanelProps {
  readonly item: StatusOverviewItem;
  readonly editor: ActiveRecordEditor;
  readonly owned: readonly string[];
  readonly trigger: RefObject<HTMLButtonElement | null>;
  readonly discussion: boolean;
  readonly openDiscussion: () => void;
  readonly occupied: boolean;
  readonly published: boolean;
  readonly moveReason: string | undefined;
}

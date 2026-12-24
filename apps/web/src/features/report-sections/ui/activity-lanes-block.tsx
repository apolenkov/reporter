"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import type { CreateSeed } from "../../../shared/hooks/dialogs/editable-list-dialog.types";
import { responsiveBoardGridClassName } from "../../../shared/ui/layout/responsive-board-grid";
import type { ItemColumn } from "../model/lead-submit-readiness/next-week-columns";
import type { KanbanItem } from "../model/status-overview-next-step/types";
import { BoardColumnHeader } from "./board-column-header";

interface ActivityLanesBlockProps {
  readonly lanes: readonly ItemColumn[];
  readonly readOnly: boolean;
  readonly onAdd: (seed: CreateSeed) => void;
  readonly renderItem: (item: KanbanItem) => ReactNode;
}

interface ActivityLaneProps {
  readonly lane: ItemColumn;
  readonly readOnly: boolean;
  readonly onAdd: (seed: CreateSeed) => void;
  readonly renderItem: (item: KanbanItem) => ReactNode;
}

function ActivityLane({ lane, readOnly, onAdd, renderItem }: ActivityLaneProps): JSX.Element {
  const t = useTranslations("leadBoard");
  return (
    <div className="min-w-0 rounded-lg bg-[var(--color-surface-hover)] p-3">
      <BoardColumnHeader col={lane} readOnly={readOnly} showProductAdd={false} onAdd={onAdd} />
      {lane.items.length === 0 ? (
        <EmptyState size="compact" className="px-3 py-3 sm:px-3" title={t("board.noItemsYet")} />
      ) : (
        <div className="space-y-2">{lane.items.map(renderItem)}</div>
      )}
    </div>
  );
}

// Activities sit in a separate row under product cards (slide precedent), not
// as peer product columns; empty boards self-suppress via zero lanes.
export function ActivityLanesBlock({
  lanes,
  ...lane
}: ActivityLanesBlockProps): JSX.Element | null {
  const t = useTranslations("leadBoard");
  if (lanes.length === 0) return null;

  return (
    <div className="mt-4 border-t border-dashed border-[var(--card-surface-border)] pt-3">
      <h3 className="mb-3 text-base font-semibold tracking-[-0.01em] text-[var(--color-primary)]">
        {t("board.projectActivities")}
      </h3>
      <div
        role="group"
        aria-label={t("board.activityItems")}
        className={responsiveBoardGridClassName(lanes.length)}
      >
        {lanes.map((column) => (
          <ActivityLane key={column.key} lane={column} {...lane} />
        ))}
      </div>
    </div>
  );
}

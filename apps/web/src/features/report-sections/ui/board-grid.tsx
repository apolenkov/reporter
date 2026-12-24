"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import type { CreateSeed } from "../../../shared/hooks/dialogs/editable-list-dialog.types";
import { responsiveBoardGridClassName } from "../../../shared/ui/layout/responsive-board-grid";
import { ITEM_CARD_REFERENCE_HEIGHT } from "../model/item-card-style";
import type { ItemColumn } from "../model/lead-submit-readiness/next-week-columns";
import type { KanbanItem } from "../model/status-overview-next-step/types";
import { ActivityLanesBlock } from "./activity-lanes-block";
import { BoardColumnHeader } from "./board-column-header";

export interface BoardGridProps {
  readonly productColumns: readonly ItemColumn[];
  readonly activityLanes: readonly ItemColumn[];
  readonly readOnly: boolean;
  readonly hasMultipleProducts: boolean;
  readonly onAdd: (seed: CreateSeed) => void;
  readonly renderItem: (item: KanbanItem) => ReactNode;
}

function ProductColumn({ col, ...board }: BoardGridProps & { readonly col: ItemColumn }) {
  const t = useTranslations("leadBoard");
  return (
    <div className="min-w-0">
      <BoardColumnHeader
        col={col}
        readOnly={board.readOnly}
        showProductAdd={board.hasMultipleProducts}
        onAdd={board.onAdd}
      />
      {col.items.length === 0 ? (
        <EmptyState
          size="compact"
          className="justify-center px-3 py-3 sm:px-3"
          style={{ minHeight: ITEM_CARD_REFERENCE_HEIGHT }}
          title={t("board.noItemsYet")}
        />
      ) : (
        <div className="space-y-2">{col.items.map(board.renderItem)}</div>
      )}
    </div>
  );
}

export function BoardGrid(props: BoardGridProps): JSX.Element {
  return (
    <>
      <div className={responsiveBoardGridClassName(props.productColumns.length)}>
        {props.productColumns.map((col) => (
          <ProductColumn key={col.key} col={col} {...props} />
        ))}
      </div>
      <ActivityLanesBlock
        lanes={props.activityLanes}
        readOnly={props.readOnly}
        onAdd={props.onAdd}
        renderItem={props.renderItem}
      />
    </>
  );
}

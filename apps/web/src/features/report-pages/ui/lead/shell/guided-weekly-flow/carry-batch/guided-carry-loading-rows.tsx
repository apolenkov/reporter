"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import {
  CARRY_CONTROL,
  CARRY_ROW,
  CARRY_ROW_LINE,
  CARRY_ROW_RECORD,
} from "./guided-carry-row-mark";

const LOADING_ROWS = 3;

// Mirrors one row: the mark, the text over its caption, the field on the right.
function LoadingRow(): JSX.Element {
  return (
    <div data-testid="guided-carry-loading-row" className={CARRY_ROW}>
      <div className={CARRY_ROW_LINE}>
        <div className={CARRY_ROW_RECORD}>
          <div className="flex min-h-[var(--touch-target-min)] shrink-0 items-center">
            <Skeleton className="size-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <Skeleton className="h-5 w-64" />
            <Skeleton className="h-4 w-44" />
          </div>
        </div>
        <div className={CARRY_CONTROL}>
          <Skeleton className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}

/** Holds the place of the rows still being read; the shown rows stay above it. */
export function CarryLoadingRows(): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <>
      <p role="status" className="sr-only">
        {t("overview.openWork.loading")}
      </p>
      <div aria-hidden="true">
        {Array.from({ length: LOADING_ROWS }, (_, index) => (
          <LoadingRow key={index} />
        ))}
      </div>
    </>
  );
}

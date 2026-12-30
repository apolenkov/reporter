"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import { WeekRecordRow } from "../../../../../../../shared/ui/layout/week-record-row";
import {
  CARRY_ANSWER,
  CARRY_BAR,
  CARRY_CONTROL,
  CARRY_HINT,
  CARRY_MARKS,
  CARRY_ROW,
  CARRY_ROW_RECORD,
  COUNT_RESERVE,
} from "./guided-carry-row-mark";

const LOADING_ROWS = 3;

// Mirrors one row: the mark, the text over its caption, the field on the right.
function LoadingRow(): JSX.Element {
  const actions = (
    <div className={CARRY_CONTROL}>
      <Skeleton className="h-11 w-full" />
    </div>
  );
  return (
    <div data-testid="guided-carry-loading-row" className={CARRY_ROW}>
      <WeekRecordRow actions={actions}>
        <div className={CARRY_ROW_RECORD}>
          <div className="flex min-h-[var(--touch-target-min)] shrink-0 items-center">
            <Skeleton className="size-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-64 max-w-full" />
            <Skeleton className="h-4 w-44 max-w-full" />
          </div>
        </div>
      </WeekRecordRow>
    </div>
  );
}

// Size the blanks with translated labels so a two-line phone hint keeps both lines.
function LoadingBar(): JSX.Element {
  const t = useTranslations("guided");
  const measure = "invisible block before:content-[attr(data-reserve)]";
  return (
    <div className={CARRY_BAR}>
      <div className={CARRY_HINT}>
        <Skeleton className="w-fit">
          <span className={measure} data-reserve={t("carry.hint")} />
        </Skeleton>
      </div>
      <div className={CARRY_MARKS}>
        <div className="inline-flex min-h-[var(--touch-target-min)] items-center gap-2 text-sm">
          <Skeleton className="size-4" />
          <Skeleton>
            <span className={measure} data-reserve={t("carry.selectAll")} />
          </Skeleton>
        </div>
        <Skeleton className="text-sm max-md:hidden">
          <span
            className={measure}
            data-reserve={t("carry.markedCount", { count: COUNT_RESERVE })}
          />
        </Skeleton>
        <div className={CARRY_ANSWER}>
          <Skeleton className="h-11" />
        </div>
      </div>
    </div>
  );
}

/** Reserve the whole list until the history and the current report can be shown together. */
export function CarryLoadingRows(): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <>
      <p role="status" className="sr-only">
        {t("overview.openWork.loading")}
      </p>
      <div aria-hidden="true">
        <LoadingBar />
        {Array.from({ length: LOADING_ROWS }, (_, index) => (
          <LoadingRow key={index} />
        ))}
      </div>
    </>
  );
}

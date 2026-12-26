"use client";

import { type JSX, useId } from "react";

import { StaleDataNotice } from "./stale-data-notice";
import { useStaleReadRegistration, useStaleReadsCovered } from "./stale-reads-registry";

interface SharedStaleNoticeProps {
  readonly updatedAt: number;
  readonly retrying: boolean;
  readonly onRetry: () => void;
}

/**
 * The stale notice of a nested panel: on its own it shows itself, inside a
 * `StaleReadsProvider` it hands the failure over to the page's one notice.
 */
export function SharedStaleNotice(props: SharedStaleNoticeProps): JSX.Element | null {
  const id = useId();
  const covered = useStaleReadsCovered();
  useStaleReadRegistration(id, {
    isError: true,
    data: true,
    dataUpdatedAt: props.updatedAt,
    isFetching: props.retrying,
    refetch: () => {
      props.onRetry();
      return Promise.resolve();
    },
  });
  return covered ? null : <StaleDataNotice {...props} />;
}

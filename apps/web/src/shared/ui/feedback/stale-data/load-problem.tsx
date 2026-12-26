import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../lib/errors/client-error-reporting";
import { SharedStaleNotice } from "./shared-stale-notice";

interface LoadProblemProps {
  readonly query: {
    readonly isError: boolean;
    readonly error: unknown;
    readonly data: unknown;
    readonly dataUpdatedAt: number;
    readonly isFetching: boolean;
    readonly refetch: () => Promise<unknown>;
  };
  /** What could not be loaded, without a full stop. */
  readonly title: string;
}

/** A failed load: an error in place of the content, or a notice above the data that stays. */
export function LoadProblem({ query, title }: LoadProblemProps): JSX.Element | null {
  const locale = useAppLocale();
  if (!query.isError) return null;
  const retry = { retrying: query.isFetching, onRetry: () => void query.refetch() };
  return query.data === undefined ? (
    <ErrorState title={formatClientErrorMessage(title, query.error, locale)} {...retry} />
  ) : (
    <SharedStaleNotice updatedAt={query.dataUpdatedAt} {...retry} />
  );
}

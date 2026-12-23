// Typed react-query state factory: builds a real QueryObserverResult so tests
// exercise the contract react-query's consumers read, instead of erasing it
// with `as unknown as ReturnType<typeof useQuery>`.
import type { QueryObserverResult } from "@tanstack/react-query";

type QueryFetchStatus = "fetching" | "paused" | "idle";

export interface QueryStateInput<TData, TError = Error> {
  readonly data: TData;
  readonly error?: TError | null;
  readonly isLoading?: boolean;
  readonly status?: "pending" | "error" | "success";
  readonly fetchStatus?: QueryFetchStatus;
  readonly refetch?: () => Promise<unknown>;
  /** When the retained data was loaded, epoch milliseconds. */
  readonly dataUpdatedAt?: number;
}

const BASE = {
  dataUpdatedAt: 0,
  isEnabled: true,
  errorUpdatedAt: 0,
  failureCount: 0,
  errorUpdateCount: 0,
  isFetched: true,
  isFetchedAfterMount: true,
  isPlaceholderData: false,
  isStale: false,
} as const;

// TanStack Query v5 still types the deprecated `isInitialLoading` as a required
// result field (always equal to `isLoading`). Building it here, as an untyped
// object spread into the result, keeps the field the contract demands without
// naming the deprecated key inside every typed result literal.
export function legacyInitialLoading(isLoading: boolean): { isInitialLoading: boolean } {
  return { isInitialLoading: isLoading };
}

function resolveRefetch<TData, TError = Error>(
  input: QueryStateInput<TData, TError>,
): QueryObserverResult<TData, TError>["refetch"] {
  return async () => {
    const { refetch, ...nextInput } = input;
    await refetch?.();
    return makeQueryState(nextInput);
  };
}

function resolveQueryStatus(
  status: "pending" | "error" | "success" | undefined,
  isLoading: boolean | undefined,
  error: unknown,
): "pending" | "error" | "success" {
  if (status != null) return status;
  if (isLoading) return "pending";
  if (error !== null) return "error";
  return "success";
}

type Result<TData, TError> = QueryObserverResult<TData, TError>;

// The fields no result variant narrows; each variant adds its own literals.
function sharedFields<TData, TError>(input: QueryStateInput<TData, TError>, isPending: boolean) {
  const fetchStatus = input.fetchStatus ?? (input.isLoading ? "fetching" : "idle");
  const isFetching = fetchStatus === "fetching";
  return {
    ...BASE,
    fetchStatus,
    isFetching,
    ...legacyInitialLoading(isPending && isFetching),
    isPaused: fetchStatus === "paused",
    isRefetching: isFetching && !isPending,
    refetch: resolveRefetch(input),
  };
}

type SharedFields<TData, TError> = Omit<typeof BASE, "dataUpdatedAt"> & {
  readonly dataUpdatedAt: number;
  readonly fetchStatus: QueryFetchStatus;
  readonly isFetching: boolean;
  readonly isInitialLoading: boolean;
  readonly isPaused: boolean;
  readonly isRefetching: boolean;
  readonly refetch: Result<TData, TError>["refetch"];
};

function pendingState<TData, TError>(shared: SharedFields<TData, TError>): Result<TData, TError> {
  return {
    ...shared,
    data: undefined,
    error: null,
    failureReason: null,
    isError: false,
    isLoading: shared.isFetching,
    isLoadingError: false,
    isPending: true,
    isRefetchError: false,
    isSuccess: false,
    status: "pending",
  };
}

function loadingErrorState<TData, TError>(
  shared: SharedFields<TData, TError>,
  error: TError,
): Result<TData, TError> {
  return {
    ...shared,
    data: undefined,
    error,
    failureReason: error,
    isError: true,
    isLoading: false,
    isLoadingError: true,
    isPending: false,
    isRefetchError: false,
    isSuccess: false,
    status: "error",
  };
}

function refetchErrorState<TData, TError>(
  shared: SharedFields<TData, TError>,
  data: TData,
  error: TError,
): Result<TData, TError> {
  return {
    ...shared,
    data,
    error,
    failureReason: error,
    isError: true,
    isLoading: false,
    isLoadingError: false,
    isPending: false,
    isRefetchError: true,
    isSuccess: false,
    status: "error",
  };
}

function errorState<TData, TError>(
  shared: SharedFields<TData, TError>,
  input: QueryStateInput<TData, TError>,
  error: TError,
): Result<TData, TError> {
  if (input.data === undefined) return loadingErrorState(shared, error);
  const dataUpdatedAt = input.dataUpdatedAt ?? BASE.dataUpdatedAt;
  return refetchErrorState({ ...shared, dataUpdatedAt }, input.data, error);
}

function successState<TData, TError>(
  shared: SharedFields<TData, TError>,
  data: TData,
): Result<TData, TError> {
  return {
    ...shared,
    data,
    error: null,
    failureReason: null,
    isError: false,
    isLoading: false,
    isLoadingError: false,
    isPending: false,
    isRefetchError: false,
    isSuccess: true,
    status: "success",
  };
}

export function makeQueryState<TData, TError = Error>(
  input: QueryStateInput<TData, TError>,
): Result<TData, TError> {
  const error = input.error ?? null;
  const status = resolveQueryStatus(input.status, input.isLoading, error);
  const shared = sharedFields(input, status === "pending");

  if (status === "pending") return pendingState(shared);
  if (status === "error" || error !== null) {
    return errorState(shared, input, error ?? (new Error("query failed") as TError));
  }
  return successState(shared, input.data);
}

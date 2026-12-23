// pathFilter/queryKey/queryOptions derive from one path so they cannot diverge.
import { vi } from "vitest";

import type { TRPCProxy } from "../shared/lib/trpc/trpc";

export interface ProcedureDescriptor {
  path: string[];
  // value | factory | "pending" (never resolves). Prefer queryByInput for parameterized queries.
  query?: unknown;
  // Input-aware stub; input lands in queryKey so distinct inputs cache separately. Incompatible with query.
  queryByInput?: (input: unknown) => unknown;
  mutation?: boolean;
}

export interface CapturedMutation {
  calls: unknown[];
  lastOptions: Record<string, unknown>;
  mutationFn: ReturnType<typeof vi.fn<(args: unknown) => Promise<unknown>>>;
}

type Stub = Record<string, unknown>;

// Matches @trpc/tanstack-react-query input-omitted key: [[...splitPath]].
function toQueryKey(path: string[]): [[...string[]]] {
  return [[...path]];
}

// Returns a new tree with the stub merged into the node at the path.
function placeStub(node: Stub, [segment, ...rest]: readonly string[], stub: Stub): Stub {
  if (segment === undefined) return { ...node, ...stub };
  const child = (node[segment] ?? {}) as Stub;
  return { ...node, [segment]: placeStub(child, rest, stub) };
}

// Input appended to the TanStack key so distinct inputs get independent cache entries.
function queryByInputStubs(path: string[], queryFnFactory: (input: unknown) => unknown): Stub {
  return {
    queryOptions: (input: unknown) => ({
      queryKey: [[...path], input],
      queryFn: () => Promise.resolve(queryFnFactory(input)),
    }),
  };
}

// "pending" never settles (loading-state fixtures); a factory is called per
// fetch so a stub can vary between calls; anything else resolves as-is.
function isQueryFactory(value: unknown): value is () => unknown {
  return typeof value === "function";
}

function resolveQueryFn(query: unknown): () => Promise<unknown> {
  if (query === "pending") return () => new Promise<never>(() => undefined);
  if (isQueryFactory(query)) {
    return () => Promise.resolve(query());
  }
  return () => Promise.resolve(query);
}

function infiniteQueryFn(input: unknown, query: unknown) {
  return ({
    pageParam,
    direction = "forward",
  }: {
    pageParam: unknown;
    direction?: "forward" | "backward";
  }) => {
    if (query === "pending") return new Promise<never>(() => undefined);
    const merged = {
      ...(input as Record<string, unknown>),
      ...(pageParam === undefined ? {} : { cursor: pageParam }),
      direction,
    };
    return typeof query === "function"
      ? Promise.resolve((query as (i: unknown) => unknown)(merged))
      : Promise.resolve(query);
  };
}

// Cursor-paginated procedures receive cursor and direction from tRPC's
// infinite-query context; the stub factory sees that actual server input.
function infiniteQueryOptions(qk: [[...string[]]], query: unknown) {
  return (
    input: unknown,
    opts: {
      readonly initialPageParam?: unknown;
      readonly getNextPageParam?: (lastPage: unknown) => unknown;
    } = {},
  ) => ({
    queryKey: infiniteQueryKey(qk, input),
    queryFn: infiniteQueryFn(input, query),
    // Mirrors tRPC: the first page param defaults to the input's own `cursor`
    // (undefined here), not a forced null.
    initialPageParam: opts.initialPageParam ?? (input as Record<string, unknown>).cursor,
    getNextPageParam: opts.getNextPageParam,
  });
}

function queryStubs(qk: [[...string[]]], query: unknown): Stub {
  const queryFn = resolveQueryFn(query);
  return {
    queryOptions: () => ({ queryKey: qk, queryFn }),
    infiniteQueryOptions: infiniteQueryOptions(qk, query),
  };
}

function infiniteQueryKey(qk: [[...string[]]], input: unknown): readonly unknown[] {
  if (input === undefined) return [...qk, { type: "infinite" }];
  const keyInput = Object.fromEntries(
    Object.entries(input as Record<string, unknown>).filter(
      ([key]) => key !== "cursor" && key !== "direction",
    ),
  );
  return [...qk, { input: keyInput, type: "infinite" }];
}

function mutationStubs(): { entry: CapturedMutation; stub: Stub } {
  const mutationFn = vi.fn();
  const entry: CapturedMutation = { calls: [], lastOptions: {}, mutationFn };
  const mutationOptions = (opts: Record<string, unknown>) => {
    entry.lastOptions = opts;
    return {
      ...opts,
      mutationFn: (...args: unknown[]): Promise<unknown> => {
        entry.calls.push(args[0]);
        return Promise.resolve(mutationFn(...args) as unknown);
      },
    };
  };
  return { entry, stub: { mutationOptions } };
}

function keyStubs(qk: [[...string[]]]): Stub {
  return {
    pathFilter: () => ({ queryKey: qk }),
    queryKey: () => qk,
    infiniteQueryKey: (input: unknown) => infiniteQueryKey(qk, input),
    infiniteQueryFilter: (input: unknown, filters: Record<string, unknown> = {}) => ({
      ...filters,
      queryKey: infiniteQueryKey(qk, input),
    }),
  };
}

function readStubs({ path, query, queryByInput }: ProcedureDescriptor): Stub {
  if (query !== undefined && queryByInput !== undefined) {
    throw new Error(`Procedure "${path.join(".")}" cannot define both query and queryByInput.`);
  }
  if (query !== undefined) return queryStubs(toQueryKey(path), query);
  return queryByInput === undefined ? {} : queryByInputStubs(path, queryByInput);
}

function buildProcedure(descriptor: ProcedureDescriptor) {
  const { path, mutation } = descriptor;
  const stub = { ...keyStubs(toQueryKey(path)), ...readStubs(descriptor) };
  if (!mutation) return { path, stub, captured: [] };
  const built = mutationStubs();
  return {
    path,
    stub: { ...stub, ...built.stub },
    captured: [[path.join("."), built.entry] as const],
  };
}

function withDefaultWeeklyReport(root: Stub): Stub {
  const path = ["weeklyReport", "get"];
  const router = root.weeklyReport as Record<string, Stub | undefined> | undefined;
  if (typeof router?.get?.queryOptions === "function") return root;
  const report = { status: "no-period", report: null };
  return placeStub(root, path, queryStubs(toQueryKey(path), report));
}

export function createMockTRPC(descriptors: ProcedureDescriptor[]): {
  proxy: TRPCProxy;
  captured: Record<string, CapturedMutation>;
} {
  const procedures = descriptors.map(buildProcedure);
  const root = procedures.reduce<Stub>((tree, { path, stub }) => placeStub(tree, path, stub), {});

  return {
    proxy: withDefaultWeeklyReport(root) as unknown as TRPCProxy,
    captured: Object.fromEntries(procedures.flatMap(({ captured }) => captured)),
  };
}

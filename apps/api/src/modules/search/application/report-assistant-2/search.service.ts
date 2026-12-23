import {
  type RecordOmissionSummary,
  type SearchHit,
  type SearchQueryInput,
  searchQueryInputSchema,
  type SearchQueryOutput,
  searchQueryOutputSchema,
  type UserSession,
} from "@weeklyreport/shared";

import { computeAllowedGroupIds } from "../../../../lib/dev-auth-fence/group-scope.js";
import { type AppLogger } from "../../../../lib/logger/logger.js";

// Prisma-free port so unit tests supply an in-memory fake; Prisma impl uses
// $queryRaw + plainto_tsquery against GIN-indexed searchTsv columns.
export interface SearchRepository {
  readonly search: (params: {
    readonly q: string;
    // 'all' is unfiltered — the service layer enforces the role gate before
    // calling. 'published' reads only immutable publication snapshots.
    readonly scope: "mine" | "all" | "published";
    readonly userId: string;
    // null → no group filter (admin). An empty array never reaches here: the
    // service short-circuits it to a zero-row result.
    readonly groupIds: readonly string[] | null;
    // Excluded types' UNION ALL chunk is omitted from the query entirely, so
    // they never consume a slot in the `limit` budget.
    readonly excludeTypes: readonly SearchHit["type"][];
    readonly limit: number;
  }) => Promise<SearchQueryOutput>;
}

// No corpus was read, so nothing can have been left out of it.
const NOTHING_OMITTED: RecordOmissionSummary = {
  risks: 0,
  decisions: 0,
  unknown: false,
};

export class SearchAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SearchAuthorizationError";
  }
}

// Search keeps the repository's null-vs-empty contract: admin is unscoped,
// while an empty computed scope short-circuits to zero rows.
function resolveSearchGroupIds(session: UserSession): readonly string[] | null {
  if (session.role === "admin") return null;
  return computeAllowedGroupIds(session);
}

// lead + viewer exclude `project`: the only Project destination is /admin,
// unreachable for both roles, so a project hit would dead-end the search.
function resolveSearchExcludeTypes(session: UserSession): readonly SearchHit["type"][] {
  return session.role === "lead" || session.role === "viewer" ? ["project"] : [];
}

// Viewers are confined to immutable published search. `scope='all'` remains
// head/admin-only; lead/head/admin retain their existing mine/all behavior.
function assertScopeAllowed(role: UserSession["role"], scope: SearchQueryInput["scope"]): void {
  if (role === "viewer" && scope !== "published") {
    throw new SearchAuthorizationError('viewer sessions require scope="published"');
  }

  if (scope === "all" && role !== "head" && role !== "admin") {
    throw new SearchAuthorizationError('scope="all" is restricted to head and admin sessions');
  }
}

// Server-side ordering: rank desc, then createdAt desc, then id asc as a
// stable tie-breaker so equal-rank rows don't shuffle between calls.
function compareHits(a: SearchHit, b: SearchHit): number {
  if (b.rank !== a.rank) return b.rank - a.rank;
  if (b.createdAt !== a.createdAt) return b.createdAt.localeCompare(a.createdAt);
  return a.id.localeCompare(b.id);
}

export class SearchService {
  constructor(
    private readonly repository: SearchRepository,
    private readonly logger: AppLogger,
  ) {}

  async query(input: SearchQueryInput, session: UserSession): Promise<SearchQueryOutput> {
    const parsed = searchQueryInputSchema.parse(input);
    assertScopeAllowed(session.role, parsed.scope);

    const groupIds = resolveSearchGroupIds(session);
    if (groupIds?.length === 0) {
      return searchQueryOutputSchema.parse({ hits: [], omissions: NOTHING_OMITTED });
    }

    const { hits, omissions } = await this.repository.search({
      scope: parsed.scope,
      userId: session.userId,
      groupIds,
      excludeTypes: resolveSearchExcludeTypes(session),
      q: parsed.q,
      limit: parsed.limit,
    });

    const limited = [...hits].sort(compareHits).slice(0, parsed.limit);
    this.logger.info("search executed", {
      scope: parsed.scope,
      role: session.role,
      hits: limited.length,
    });
    return searchQueryOutputSchema.parse({ hits: limited, omissions });
  }
}

import {
  type AliasKind,
  buildEntityAliasIndex,
  normalizeEntityReference,
  resolveExactAlias,
} from "./entity-alias-index.js";
import type {
  AccessibleEntity,
  AccessibleEntityCatalog,
  ClarificationSet,
  ClarificationTokenDescriptor,
  ReferenceSlot,
  ResolveSearchPlanInput,
  SingleReferenceOutcome,
} from "./entity-resolver.types.js";

const MAX_CLARIFICATION_OPTIONS = 20;

export const uniqueStrings = (values: readonly string[]): readonly string[] => [...new Set(values)];

export const referenceKey = (kind: AliasKind, reference: string): string =>
  `${kind}:${normalizeEntityReference(reference)}`;

const mergeEntityGroup = (entities: readonly AccessibleEntity[]): readonly AccessibleEntity[] => {
  const [first] = entities;
  if (!first) return [];
  if (entities.length === 1) return [first];
  return [
    {
      ...first,
      aliases: uniqueStrings(entities.flatMap(({ aliases }) => aliases)),
    },
  ];
};

/** Build an alias catalog from occurrences already filtered by current ACL. */
export const buildAccessibleEntityCatalog = (
  entities: readonly AccessibleEntity[],
): AccessibleEntityCatalog => {
  const merged = [...Map.groupBy(entities, ({ kind, id }) => `${kind}:${id}`).values()].flatMap(
    mergeEntityGroup,
  );
  return {
    entities: merged,
    index: buildEntityAliasIndex(
      merged.map(({ kind, id, label, aliases }) => ({
        kind,
        id,
        aliases: uniqueStrings([label, ...aliases]),
      })),
    ),
  };
};

const accessibleEntitiesForAlias = (
  catalog: AccessibleEntityCatalog,
  kind: AliasKind,
  reference: string,
): readonly AccessibleEntity[] => {
  const ids = uniqueStrings(
    resolveExactAlias(catalog.index, reference)
      .filter((entry) => entry.kind === kind)
      .map((entry) => entry.id),
  );
  return ids.flatMap((id) =>
    catalog.entities.filter((entity) => entity.kind === kind && entity.id === id),
  );
};

const entityById = (
  catalog: AccessibleEntityCatalog,
  kind: AliasKind,
  id: string,
): AccessibleEntity | undefined =>
  catalog.entities.find((entity) => entity.kind === kind && entity.id === id);

const sortEntities = (entities: readonly AccessibleEntity[]): readonly AccessibleEntity[] =>
  [...entities].sort(
    (left, right) =>
      normalizeEntityReference(left.label).localeCompare(normalizeEntityReference(right.label)) ||
      left.id.localeCompare(right.id),
  );

type TokenIssuer = Pick<ResolveSearchPlanInput, "actorId" | "tokenCodec">;

const createClarification = (
  entities: readonly AccessibleEntity[],
  slot: ReferenceSlot,
  { actorId, tokenCodec }: TokenIssuer,
): ClarificationSet => {
  const sorted = sortEntities(entities);
  return {
    options: sorted.slice(0, MAX_CLARIFICATION_OPTIONS).map((entity) => ({
      label: entity.label,
      token: tokenCodec.encode({
        actorId,
        entityKind: entity.kind,
        entityId: entity.id,
        reference: slot.reference,
      }),
    })),
    total: sorted.length,
    truncated: sorted.length > MAX_CLARIFICATION_OPTIONS,
  };
};

export const addToken = (
  index: ReadonlyMap<string, readonly ClarificationTokenDescriptor[]>,
  token: ClarificationTokenDescriptor,
): ReadonlyMap<string, readonly ClarificationTokenDescriptor[]> => {
  const key = referenceKey(token.entityKind, token.reference);
  return new Map(index).set(key, [...(index.get(key) ?? []), token]);
};

const uniqueTokenIds = (tokens: readonly ClarificationTokenDescriptor[]): readonly string[] =>
  uniqueStrings(tokens.map((token) => token.entityId));

const resolveWithToken = (
  catalog: AccessibleEntityCatalog,
  tokens: readonly ClarificationTokenDescriptor[],
  kind: AliasKind,
): SingleReferenceOutcome => {
  const ids = uniqueTokenIds(tokens);
  if (ids.length !== 1) return { kind: "no_results" };
  const id = ids[0];
  return id && entityById(catalog, kind, id) ? { kind: "resolved", id } : { kind: "no_results" };
};

interface ReferenceResolution extends TokenIssuer {
  readonly tokenIndex: ReadonlyMap<string, readonly ClarificationTokenDescriptor[]>;
}

export const resolveReference = (
  catalog: AccessibleEntityCatalog,
  slot: ReferenceSlot,
  { tokenIndex, actorId, tokenCodec }: ReferenceResolution,
): SingleReferenceOutcome => {
  const tokens = tokenIndex.get(referenceKey(slot.kind, slot.reference)) ?? [];
  if (tokens.length > 0) {
    return resolveWithToken(catalog, tokens, slot.kind);
  }

  const entities = accessibleEntitiesForAlias(catalog, slot.kind, slot.reference);
  if (entities.length === 0) return { kind: "no_results" };
  if (entities.length === 1) {
    return { kind: "resolved", id: entities[0]?.id ?? "" };
  }
  return {
    kind: "clarification_required",
    ...createClarification(entities, slot, { actorId, tokenCodec }),
  };
};

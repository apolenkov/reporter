export interface PushRef {
  readonly localRef: string;
  readonly localSha: string;
  readonly remoteRef: string;
  readonly remoteSha: string;
}

export interface ParsedPushRefs {
  readonly refs: readonly PushRef[];
  readonly error?: string;
}

export interface PushRefDecision {
  readonly kind: "checks" | "deletions-only" | "reject";
  readonly targetIsMain: boolean;
  readonly reason?: string;
}

export type CommitResolver = (sha: string) => string | undefined;

const ZERO_SHA = /^0+$/u;
const EXPECTED_FIELDS = 4;

const mismatchReason = (headSha: string, pushedSha: string): string =>
  `checked tree is ${headSha}, pushed commit is ${pushedSha}; check out the branch first`;

export const parsePushRefs = (raw: string): ParsedPushRefs => {
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const refs: PushRef[] = [];
  for (const line of lines) {
    const fields = line.split(/\s+/u);
    if (fields.length !== EXPECTED_FIELDS) {
      return { refs: [], error: `malformed pre-push line: ${line}` };
    }
    const [localRef, localSha, remoteRef, remoteSha] = fields;
    if (
      localRef === undefined ||
      localSha === undefined ||
      remoteRef === undefined ||
      remoteSha === undefined
    ) {
      return { refs: [], error: `malformed pre-push line: ${line}` };
    }
    refs.push({ localRef, localSha, remoteRef, remoteSha });
  }
  return { refs };
};

const pushedCommit = (ref: PushRef, dereferenceCommit: CommitResolver): string | undefined =>
  ref.localRef.startsWith("refs/tags/") ? dereferenceCommit(ref.localSha) : ref.localSha;

const evaluateRef = (
  ref: PushRef,
  headSha: string,
  dereferenceCommit: CommitResolver,
): PushRefDecision | undefined => {
  if (ZERO_SHA.test(ref.localSha)) return undefined;
  const commit = pushedCommit(ref, dereferenceCommit);
  if (commit === undefined) {
    return {
      kind: "reject",
      targetIsMain: false,
      reason: `cannot resolve pushed ref ${ref.localRef} (${ref.localSha}) to a commit`,
    };
  }
  if (commit !== headSha) {
    return {
      kind: "reject",
      targetIsMain: false,
      reason: mismatchReason(headSha, commit),
    };
  }
  return undefined;
};

export const decidePushRefs = (
  refs: readonly PushRef[],
  headSha: string,
  dereferenceCommit: CommitResolver,
): PushRefDecision => {
  if (refs.length === 0) return { kind: "checks", targetIsMain: false };
  const hasUpdate = refs.some((ref) => !ZERO_SHA.test(ref.localSha));
  if (!hasUpdate) return { kind: "deletions-only", targetIsMain: false };
  const targetIsMain = refs.some(
    (ref) => !ZERO_SHA.test(ref.localSha) && ref.remoteRef === "refs/heads/main",
  );
  for (const ref of refs) {
    const rejected = evaluateRef(ref, headSha, dereferenceCommit);
    if (rejected !== undefined) {
      return { ...rejected, targetIsMain };
    }
  }
  return { kind: "checks", targetIsMain };
};

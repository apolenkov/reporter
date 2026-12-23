export type AiProviderActivationReadiness =
  | Readonly<{
      mode: "prepared";
      sourceFingerprint: string;
      sourceGeneration: bigint;
    }>
  | Readonly<{
      mode: "reuse_active_scope";
      activeRevisionId: string;
      sourceFingerprint: string;
      sourceGeneration: bigint;
    }>;

export type PreparationEvidence = Readonly<{
  preparationCompleted: number;
  preparationTotal: number;
  preparationFailed: number;
  preparationStartedAt: Date | null;
  preparationFinishedAt: Date | null;
  preparationElapsedMs: number;
  preparationSourceFingerprint: string;
  preparationSourceGeneration: bigint;
}>;

const isCompletePreparation = (
  evidence: Partial<PreparationEvidence>,
  readiness: AiProviderActivationReadiness,
): evidence is PreparationEvidence =>
  !(
    evidence.preparationSourceFingerprint !== readiness.sourceFingerprint ||
    evidence.preparationSourceFingerprint.length === 0 ||
    evidence.preparationSourceGeneration !== readiness.sourceGeneration ||
    typeof evidence.preparationCompleted !== "number" ||
    evidence.preparationCompleted < 0 ||
    typeof evidence.preparationTotal !== "number" ||
    evidence.preparationTotal < 0 ||
    evidence.preparationCompleted !== evidence.preparationTotal ||
    evidence.preparationFailed !== 0 ||
    (evidence.preparationStartedAt !== null && !(evidence.preparationStartedAt instanceof Date)) ||
    !(evidence.preparationFinishedAt instanceof Date) ||
    typeof evidence.preparationElapsedMs !== "number" ||
    evidence.preparationElapsedMs < 0
  );

export const matchingPreparationEvidence = (
  value: Readonly<Record<keyof PreparationEvidence, unknown>>,
  readiness: AiProviderActivationReadiness,
): PreparationEvidence | null => {
  const evidence = value as Partial<PreparationEvidence>;
  if (!isCompletePreparation(evidence, readiness)) return null;
  return {
    preparationCompleted: evidence.preparationCompleted,
    preparationTotal: evidence.preparationTotal,
    preparationFailed: evidence.preparationFailed,
    preparationStartedAt: evidence.preparationStartedAt,
    preparationFinishedAt: evidence.preparationFinishedAt,
    preparationElapsedMs: evidence.preparationElapsedMs,
    preparationSourceFingerprint: evidence.preparationSourceFingerprint,
    preparationSourceGeneration: evidence.preparationSourceGeneration,
  };
};

export const passingCompositeEvidence = (value: unknown): boolean => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const result = value as Record<string, unknown>;
  const lanePassed = (lane: unknown): boolean => {
    if (!lane || typeof lane !== "object" || Array.isArray(lane)) return false;
    const value = lane as Record<string, unknown>;
    const capabilities = value.capabilities;
    return (
      value.status === "passed" &&
      Array.isArray(capabilities) &&
      capabilities.length > 0 &&
      capabilities.every(
        (capability) =>
          Boolean(capability) &&
          typeof capability === "object" &&
          (capability as Record<string, unknown>).status === "passed",
      )
    );
  };
  return (
    result.status === "passed" && lanePassed(result.generation) && lanePassed(result.embeddings)
  );
};

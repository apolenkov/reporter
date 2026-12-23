interface ComparableRisk {
  readonly projectId: string | null;
  readonly stableId: string;
  readonly text: string;
}

export interface ComparableRiskReport {
  readonly sections: readonly { readonly risks: readonly ComparableRisk[] }[];
}

// Case, spacing and Unicode form do not make a retyped risk a different one.
function comparableText(text: string): string {
  return text.normalize("NFKC").trim().replaceAll(/\s+/gu, " ").toLowerCase();
}

// One earlier risk explains at most one later risk, so each match uses it up.
function withoutMatched(
  current: readonly ComparableRisk[],
  previous: readonly ComparableRisk[],
  keyOf: (risk: ComparableRisk) => string,
) {
  const earlier = Map.groupBy(previous, keyOf);
  const unmatched = current.filter((risk) => earlier.get(keyOf(risk))?.pop() === undefined);
  return { current: unmatched, previous: [...earlier.values()].flat() };
}

// A risk is new when the previous period has none of the same product with its
// identity or its text. Identities are matched first: a copied risk gets a new
// one, so only the text can still recognize it.
function newRisksSince(
  report: ComparableRiskReport,
  previous: ComparableRiskReport,
  projectId?: string,
): readonly ComparableRisk[] {
  const risksOf = ({ sections }: ComparableRiskReport) =>
    sections
      .flatMap((section) => section.risks)
      .filter((risk) => projectId === undefined || risk.projectId === projectId);
  const byIdentity = withoutMatched(risksOf(report), risksOf(previous), (risk) =>
    JSON.stringify([risk.projectId, risk.stableId]),
  );
  return withoutMatched(byIdentity.current, byIdentity.previous, (risk) =>
    JSON.stringify([risk.projectId, comparableText(risk.text)]),
  ).current;
}

/** New risks of each period, oldest first; the first one has no predecessor. */
export function newRisksByPeriod(
  reports: readonly ComparableRiskReport[],
  projectId?: string,
): readonly (readonly ComparableRisk[] | null)[] {
  return reports.map((report, index) => {
    const previous = reports[index - 1];
    return previous === undefined ? null : newRisksSince(report, previous, projectId);
  });
}

export function countNewRisks(
  periods: ReturnType<typeof newRisksByPeriod>,
  belongs: (risk: ComparableRisk) => boolean,
): (number | null)[] {
  return periods.map((risks) => (risks === null ? null : risks.filter(belongs).length));
}

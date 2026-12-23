// History fields of snapshots that carry no risk: nothing is open, and every
// period after the first has nothing new against its predecessor.
const zeros = (periods: number): number[] => Array.from({ length: periods }, () => 0);
const fresh = (periods: number): (number | null)[] =>
  zeros(periods).map((zero, index) => (index === 0 ? null : zero));

export const quietRow = (
  periods: number,
): { riskCounts: number[]; newRiskCounts: (number | null)[] } => ({
  riskCounts: zeros(periods),
  newRiskCounts: fresh(periods),
});

export const quietTotals = (
  periods: number,
): { openRisks: number[]; newRisksWithoutProduct: (number | null)[] } => ({
  openRisks: zeros(periods),
  newRisksWithoutProduct: fresh(periods),
});

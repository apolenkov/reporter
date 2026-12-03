/**
 * Converts a computed custom-property length to CSS pixels. Custom properties
 * are not resolved by the browser, so "4.125rem" stays in rem.
 * Returns null for an empty or unsupported value.
 */
export function cssLengthToPx(
  value: string,
  rootFontSizePx: number,
): number | null {
  const trimmed = value.trim().toLowerCase();
  const unit = ["rem", "px"].find((suffix) => trimmed.endsWith(suffix));
  const rem = unit === "rem";
  const amount = unit
    ? trimmed.slice(0, trimmed.length - unit.length)
    : trimmed;
  if (amount === "") return null;
  const number = Number(amount);
  if (!Number.isFinite(number)) return null;
  return rem ? number * rootFontSizePx : number;
}

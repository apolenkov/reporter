// k6 validates the full duration grammar, including unitless milliseconds.
export function readDuration(raw: string | undefined): string {
  return raw === undefined || raw === "" ? "3m" : raw;
}

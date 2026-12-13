// Local-time stamps in the two `date` formats the scripts print.
const pad = (value: number): string => String(value).padStart(2, "0");

/** `date +%Y%m%d-%H%M%S` in local time. */
export function timestamp(now = new Date()): string {
  const day = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  return `${day}-${clock(now, "")}`;
}

/** `date +%H:%M:%S` in local time. */
export function clock(now = new Date(), separator = ":"): string {
  return [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((part) => pad(part))
    .join(separator);
}

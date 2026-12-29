type PageData = string | readonly string[] | null;

/** A standalone page expression. Only percent-encoded UTF-8 bytes enter the script. */
export function pageValue(value: PageData): string {
  const hex = Buffer.from(JSON.stringify(value), "utf8").toString("hex");
  const encoded = hex.replaceAll(/../gu, "%$&");
  return `JSON.parse(decodeURIComponent("${encoded}"))`;
}

/** Keeps a short name on one line: the spaces inside it do not wrap. */
export function unbrokenName(name: string): string {
  return name.replaceAll(" ", "\u00A0");
}

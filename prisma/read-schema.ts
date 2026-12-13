import { readdirSync, readFileSync } from "node:fs";

/** The whole schema as one text: the root file and every file in `models`. */
export function readPrismaSchema(): string {
  const models = new URL("./models/", import.meta.url);
  return [
    new URL("./schema.prisma", import.meta.url),
    ...readdirSync(models)
      .filter((name) => name.endsWith(".prisma"))
      .toSorted((a, b) => a.localeCompare(b))
      .map((name) => new URL(name, models)),
  ]
    .map((url) => readFileSync(url, "utf8"))
    .join("\n");
}

import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? "apps/web/.next");
const forbidden = /agentation|127\.0\.0\.1|:4747(?!\d)/iu;
function containsMarker(file: string): boolean {
  return forbidden.test(file.slice(root.length)) || forbidden.test(readFileSync(file, "utf8"));
}

function inspectTree(tree: string): void {
  const directory = join(root, tree);
  const files = readdirSync(directory, { recursive: true, withFileTypes: true }).filter(
    (entry) => !entry.isDirectory(),
  );
  if (files.length === 0) throw new Error(`Empty build directory: ${directory}`);
  files.forEach((entry) => {
    const file = join(entry.parentPath, entry.name);
    if (!entry.isFile()) throw new Error(`Unexpected build entry: ${file}`);
    if (containsMarker(file)) {
      console.error(`Feedback marker in ${file}`);
      process.exitCode = 1;
    }
  });
  console.log(tree, files.length);
}
inspectTree("static");
inspectTree("server");

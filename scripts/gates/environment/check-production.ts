import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? "apps/web/.next");
const widgetMarkers = [
  // The portal host keeps popups outside application layout.
  "data-agentation-portal",
  // The shadow root identifies its injected style elements with this attribute.
  "data-agentation-styles",
  // Layout mode persists drag operations under this stable storage prefix.
  "agentation-rearrange-",
  // The native toolbar root identifies itself with both public DOM attributes.
  "data-agentation-toolbar",
  "data-feedback-toolbar",
];

function containsMarker(file: string, tree: string): boolean {
  const content = readFileSync(file, "utf8");
  // Require a host so a numeric webpack module ID cannot look like the demo port.
  if (/(?:\blocalhost|\b[\w-]+\.[\w-]+|\/\/[\w-]+|\[[\da-f:]+\]):4747(?!\d)/iu.test(content))
    return true;
  // The REST base is a delivery client dependency, not a historical label.
  if (tree === "static" && content.includes("/api/v1/agentation")) return true;
  return widgetMarkers.some((marker) => content.includes(marker));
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
    if (containsMarker(file, tree)) {
      console.error(`Feedback marker in ${file}`);
      process.exitCode = 1;
    }
  });
  console.log(tree, files.length);
}
inspectTree("static");
inspectTree("server");

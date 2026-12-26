import type { ReactElement, ReactNode } from "react";
import type { JSX } from "react";

const MARKER_STRIDE = 2;
const ODD_MARKER_POSITION = 1;

type HeadingTag = "h3" | "h4" | "h5" | "h6";

type MarkdownLine =
  | Readonly<{
      kind: "heading";
      tag: HeadingTag;
      text: string;
    }>
  | Readonly<{ kind: "list"; text: string }>
  | Readonly<{ kind: "paragraph"; text: string }>
  | Readonly<{ kind: "spacer" }>;

type MarkdownBlock =
  | Readonly<{
      key: string;
      kind: "heading";
      tag: HeadingTag;
      text: string;
    }>
  | Readonly<{
      key: string;
      kind: "list";
      items: readonly Readonly<{ key: string; text: string }>[];
    }>
  | Readonly<{ key: string; kind: "paragraph"; text: string }>
  | Readonly<{ key: string; kind: "spacer" }>;

const inlineNodes = (value: string): ReactNode[] => {
  const occurrences = new Map<string, number>();
  const parts = value.split("**");
  return parts.map((part, position) => {
    const occurrence = occurrences.get(part) ?? 0;
    occurrences.set(part, occurrence + 1);
    const isOddSegment = position % MARKER_STRIDE === ODD_MARKER_POSITION;
    const isEmphasized = isOddSegment && position < parts.length - 1;
    const text = isOddSegment && !isEmphasized ? `**${part}` : part;
    const key = `${isEmphasized ? "strong" : "plain"}-${part}-${occurrence}`;
    return isEmphasized ? <strong key={key}>{part}</strong> : <span key={key}>{text}</span>;
  });
};

const HEADING_MARKERS: readonly (readonly [marker: string, tag: HeadingTag])[] = [
  ["###### ", "h6"],
  ["##### ", "h6"],
  ["#### ", "h6"],
  ["### ", "h5"],
  ["## ", "h4"],
  ["# ", "h3"],
];

const headingLine = (trimmed: string): MarkdownLine | null => {
  const found = HEADING_MARKERS.find(([marker]) => trimmed.startsWith(marker));
  if (!found) return null;
  const [marker, tag] = found;
  return { kind: "heading", tag, text: trimmed.slice(marker.length) };
};

const lineContent = (line: string): MarkdownLine => {
  const trimmed = line.trim();
  const heading = headingLine(trimmed);
  if (heading) return heading;
  if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
    return { kind: "list", text: trimmed.slice(2) };
  }
  if (trimmed.length === 0) {
    return { kind: "spacer" };
  }
  return { kind: "paragraph", text: trimmed };
};

interface OpenList {
  readonly position: number;
  readonly items: { readonly key: string; readonly text: string }[];
}

// Returns the value for the open list after it: none.
function closeOpenList(blocks: MarkdownBlock[], list: OpenList | null): null {
  if (list) blocks.push({ key: `list-${list.position}`, kind: "list", items: list.items });
  return null;
}

export const parseBlocks = (markdown: string): MarkdownBlock[] => {
  const blocks: MarkdownBlock[] = [];
  const openList: { current: OpenList | null } = { current: null };
  for (const [position, line] of markdown.split("\n").entries()) {
    const content = lineContent(line);
    if (content.kind === "list") {
      const current = (openList.current ??= { position, items: [] });
      current.items.push({ key: `line-${position}`, text: content.text });
    } else {
      openList.current = closeOpenList(blocks, openList.current);
      blocks.push({ ...content, key: `line-${position}` });
    }
  }
  closeOpenList(blocks, openList.current);
  return blocks;
};

const SMALL_HEADING_CLASS = "mt-2 text-sm font-medium text-[var(--color-foreground)] first:mt-0";

const HEADING_CLASS: Readonly<Record<HeadingTag, string>> = {
  h3: "mt-4 text-base font-semibold text-[var(--color-foreground)] first:mt-0",
  h4: "mt-3 text-sm font-semibold text-[var(--color-foreground)] first:mt-0",
  h5: SMALL_HEADING_CLASS,
  h6: SMALL_HEADING_CLASS,
};

const renderHeading = (content: Extract<MarkdownBlock, { kind: "heading" }>): ReactElement => {
  const Heading = content.tag;
  return (
    <Heading key={content.key} className={HEADING_CLASS[content.tag]}>
      {inlineNodes(content.text)}
    </Heading>
  );
};

const renderBlock = (content: MarkdownBlock): ReactElement => {
  if (content.kind === "heading") return renderHeading(content);
  if (content.kind === "list") {
    return (
      <ul key={content.key} className="list-disc space-y-1 pl-5 marker:text-[var(--color-primary)]">
        {content.items.map((item) => (
          <li key={item.key} className="pl-1 leading-6">
            {inlineNodes(item.text)}
          </li>
        ))}
      </ul>
    );
  }
  if (content.kind === "spacer") {
    return <div key={content.key} aria-hidden="true" className="h-2" />;
  }
  return (
    <p key={content.key} className="whitespace-pre-wrap leading-6">
      {inlineNodes(content.text)}
    </p>
  );
};

export function LeadReportAssistantMarkdown({
  markdown,
}: {
  readonly markdown: string;
}): JSX.Element {
  return (
    <div className="space-y-1 text-sm text-[var(--color-foreground)]">
      {parseBlocks(markdown).map(renderBlock)}
    </div>
  );
}

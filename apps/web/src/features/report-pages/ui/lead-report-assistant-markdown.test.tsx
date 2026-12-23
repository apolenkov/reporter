// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LeadReportAssistantMarkdown, parseBlocks } from "./lead-report-assistant-markdown";

describe("LeadReportAssistantMarkdown paragraph grammar", () => {
  it("renders every physical line as its own paragraph, not a CommonMark soft break", () => {
    // The assistant answers in a chat style where a single newline already
    // separates statements; merging lines would glue unrelated sentences.
    const { container } = render(
      <LeadReportAssistantMarkdown markdown={"First line\nSecond line"} />,
    );

    const paragraphs = container.querySelectorAll("p");
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toHaveTextContent("First line");
    expect(paragraphs[1]).toHaveTextContent("Second line");
  });

  it("keeps a blank line as spacing and groups consecutive bullets in one list", () => {
    const { container } = render(
      <LeadReportAssistantMarkdown markdown={"Intro\n\n- one\n- two\n\nOutro"} />,
    );

    expect(container.querySelectorAll("p")).toHaveLength(2);
    expect(container.querySelectorAll("ul")).toHaveLength(1);
    expect(container.querySelectorAll("li")).toHaveLength(2);
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
  });

  it("keeps assistant headings below the page title", () => {
    const { container } = render(
      <LeadReportAssistantMarkdown markdown={"# First\n\n## Second\n\n### Third\n\n#### Fourth"} />,
    );

    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelector("h2")).toBeNull();
    expect(container.querySelector("h3")).toHaveTextContent("First");
    expect(container.querySelector("h4")).toHaveTextContent("Second");
    expect(container.querySelector("h5")).toHaveTextContent("Third");
    expect(container.querySelector("h6")).toHaveTextContent("Fourth");
  });

  it("parses 100 000 paragraphs and a 100 000-item list in one pass", () => {
    const paragraphs = parseBlocks("line\n".repeat(100_000).trimEnd());
    expect(paragraphs).toHaveLength(100_000);
    expect(paragraphs[0]?.kind).toBe("paragraph");

    const blocks = parseBlocks("- item\n".repeat(100_000).trimEnd());
    expect(blocks).toHaveLength(1);
    const list = blocks[0];
    expect(list?.kind).toBe("list");
    if (list?.kind !== "list") throw new Error("Expected a list block");
    expect(list.items).toHaveLength(100_000);
  });
});

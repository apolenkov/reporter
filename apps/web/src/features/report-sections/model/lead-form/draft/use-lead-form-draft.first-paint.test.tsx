// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../i18n/provider";
import { makeReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import { leadFormGenerationOf } from "../lead-form-generation";
import { createInMemoryLeadFormWriteAdapter } from "../lead-form-write-port/lead-form-write-port.in-memory";
import { useLeadFormDraft } from "../use-lead-form-draft-core/use-lead-form-draft";

const SECTION = makeReportSectionFixture({ version: 7, status: "submitted" });

function FirstPaint() {
  const draft = useLeadFormDraft({
    writePort: createInMemoryLeadFormWriteAdapter({ saveDraft: vi.fn(), submit: vi.fn() }),
    generation: leadFormGenerationOf(SECTION),
    serverSection: SECTION,
    sectionIdForActions: SECTION.reportSectionId,
    serverReadOnly: true,
    refetchSection: vi.fn(),
    crossAuthors: [],
    isEveryone: false,
  });
  return JSON.stringify([draft.draft?.reportSectionId, draft.version, draft.isSubmitted]);
}

it("shows the section as it was read before the draft is seeded", () => {
  const html = renderToStaticMarkup(
    <I18nProvider initialLocale="en">
      <FirstPaint />
    </I18nProvider>,
  );
  const text = new DOMParser().parseFromString(html, "text/html").body.textContent;
  expect(JSON.parse(text)).toEqual([SECTION.reportSectionId, 7, true]);
});

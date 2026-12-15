import { describe, expect, it } from "vitest";

import { createNullLogger } from "../../../../lib/logger/logger.js";
import { NOOP_REPORT_SECTIONS_TELEMETRY } from "../lead-form/report-sections-telemetry.port.js";
import { ReportSectionsService } from "./report-sections.service";
import {
  AUTHOR_ID,
  baseSection,
  createRepository,
  PROJECT_ID_1,
  validDraft,
} from "./report-sections.submit.fixtures.js";

describe("ReportSectionsService — risk/decision Zod validation", () => {
  it("rejects risk with empty risk text", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.saveDraft(
        validDraft({
          risks: [
            {
              projectId: PROJECT_ID_1,
              risk: "",
              impact: "Some impact",
              mitigation: "Some mitigation",
              severity: "at-risk",
              // keep stageNames valid so the rejection
              // stays attributable to the empty text under test.
              stageNames: ["Development"],
            },
          ],
        }),
        AUTHOR_ID,
      ),
    ).rejects.toThrow();
  });

  it("keeps a draft risk whose impact is left empty as a missing detail", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    const saved = await service.saveDraft(
      validDraft({
        risks: [
          {
            projectId: PROJECT_ID_1,
            risk: "A valid risk",
            impact: "",
            mitigation: "Some mitigation",
            severity: "at-risk",
            stageNames: ["Development"],
          },
        ],
      }),
      AUTHOR_ID,
    );

    expect(saved.risks).toMatchObject([{ impact: null, mitigation: "Some mitigation" }]);
  });

  it("rejects risk without stageNames", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.saveDraft(
        validDraft({
          risks: [
            {
              projectId: PROJECT_ID_1,
              risk: "A valid risk",
              impact: "Some impact",
              mitigation: "Some mitigation",
              severity: "at-risk",
            },
          ],
        }),
        AUTHOR_ID,
      ),
    ).rejects.toThrow();
  });

  it("rejects decision with empty text", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.saveDraft(
        validDraft({
          decisions: [
            {
              productId: PROJECT_ID_1,
              text: "",
              owner: "Owner",
              impact: "Impact",
              stageNames: ["Development"],
            },
          ],
        }),
        AUTHOR_ID,
      ),
    ).rejects.toThrow();
  });

  it("rejects decision with empty owner", async () => {
    const service = new ReportSectionsService(
      createRepository(baseSection),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      createNullLogger(),
    );

    await expect(
      service.saveDraft(
        validDraft({
          decisions: [
            {
              productId: PROJECT_ID_1,
              text: "Valid decision",
              owner: "",
              impact: "Impact",
              stageNames: ["Development"],
            },
          ],
        }),
        AUTHOR_ID,
      ),
    ).rejects.toThrow();
  });
});

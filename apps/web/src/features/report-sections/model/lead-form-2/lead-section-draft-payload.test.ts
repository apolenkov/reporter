import {
  draftSaveSchema,
  incompleteDraftSaveSchema,
  type ReportSectionReadModel,
  submitSectionSchema,
} from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import {
  makeProjectFixture,
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import { encodeDraftSaveComparisonKey } from "../autosave/conflict-retained-edits/draft-save-comparison-key";
import { applyDraftPatch } from "../lead-form/draft/lead-form-draft-patch";
import { countLocalOnlyRows, sectionToDraftPayload } from "./lead-section-draft-payload";
import { buildLeadSubmitPayload } from "./lead-submit-payload";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "99999999-9999-4999-8999-999999999999";
const STABLE_ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function makeSection(overrides: ReportSectionFixture = {}): ReportSectionReadModel {
  return makeReportSectionFixture({
    reportSectionId: "22222222-2222-4222-8222-222222222222",
    reportId: "33333333-3333-4333-8333-333333333333",
    authorId: "44444444-4444-4444-8444-444444444444",
    authorName: "Test Lead",
    ...overrides,
  });
}

// Distinct per fixture so a mapper that swaps risk/decision stableIds (not
// just drops them) also fails the round-trip assertions below.
const RISK_STABLE_ID = "77777777-7777-4777-8777-777777777777";
const DECISION_STABLE_ID = "88888888-8888-4888-8888-888888888888";

function makeRisk(impact: string) {
  return {
    id: "55555555-5555-4555-8555-555555555555",
    stableId: RISK_STABLE_ID,
    projectId: PROJECT_ID,
    activityId: null,
    risk: "Delivery risk",
    impact,
    mitigation: "Mitigate it",
    severity: "at-risk" as const,
    stageNames: [],
  };
}

function makeDecision(overrides: Record<string, string>) {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    stableId: DECISION_STABLE_ID,
    productId: PROJECT_ID,
    activityId: null,
    text: "Choose a path",
    owner: "Test Lead",
    impact: "Delivery impact",
    deadline: null,
    resolvedAt: null,
    stageNames: [],
    ...overrides,
  };
}

function makeItem(
  overrides: Partial<ReportSectionReadModel["items"][number]> = {},
): ReportSectionReadModel["items"][number] {
  return {
    id: ITEM_ID,
    stableId: STABLE_ITEM_ID,
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Implement the report",
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Development"],
    priorityRank: 1,
    pausedReason: null,
    ...overrides,
  };
}

describe("sectionToDraftPayload", () => {
  it("keeps the weekly result and next commitment distinct in the save payload", () => {
    const payload = sectionToDraftPayload(
      makeSection({
        items: [makeItem({ nextStepText: "Test it next period" })],
      }),
    );
    expect(payload.items[0]).toMatchObject({
      text: "Implement the report",
      nextStepText: "Test it next period",
      stableId: STABLE_ITEM_ID,
    });
  });
  it("maps product, stage, and activity statuses", () => {
    const payload = sectionToDraftPayload(
      makeSection({
        projects: [
          {
            projectId: PROJECT_ID,
            projectName: "Portal",
            trafficLight: "yellow",
            ownedStages: [
              {
                stageId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
                stageName: "Development",
                sortOrder: 3,
                status: "red",
              },
            ],
          },
        ],
        activities: [
          {
            activityId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            activityName: "Hiring",
            titleOverride: "Hiring pipeline",
            status: "green",
            note: "Two interviews",
            linkedProducts: [],
            derivedStatus: null,
          },
        ],
      }),
    );

    // No risk backs the red mark, so the product has no status of its own; the
    // draft still keeps the mark the author once made on the stage.
    expect(payload.projectStatuses).toEqual([{ projectId: PROJECT_ID, status: undefined }]);
    expect(payload.stageStatuses).toEqual([
      {
        projectId: PROJECT_ID,
        stageId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        status: "red",
      },
    ]);
    expect(payload.activityStatuses).toEqual([
      {
        activityId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        status: "green",
        titleOverride: "Hiring pipeline",
        note: "Two interviews",
      },
    ]);
  });

  it("filters blank items and retains pausedReason only for paused items", () => {
    const payload = sectionToDraftPayload(
      makeSection({
        items: [
          makeItem({ text: " ".repeat(3) }),
          makeItem({
            id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            workflowStatus: "paused",
            pausedReason: "Waiting for security review",
          }),
          makeItem({
            id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
            pausedReason: "Stale reason",
          }),
        ],
      }),
    );

    expect(payload.items).toHaveLength(2);
    expect(payload.items.map((item) => item.pausedReason)).toEqual([
      "Waiting for security review",
      null,
    ]);
  });

  it("saves a named risk with a blank impact as an unfinished draft", () => {
    const risk = makeRisk(" ".repeat(3));
    const payload = sectionToDraftPayload(makeSection({ risks: [risk] }));

    expect(payload.risks).toEqual([{ ...risk, impact: null }]);
    expect(payload.risks[0]?.stableId).toBe(RISK_STABLE_ID);
  });

  it("saves a named risk with no mitigation yet", () => {
    const risk = { ...makeRisk("Schedule slips"), mitigation: "" };
    const payload = sectionToDraftPayload(makeSection({ risks: [risk] }));

    expect(payload.risks).toEqual([{ ...risk, mitigation: null }]);
  });

  it("keeps a risk without a name local", () => {
    const payload = sectionToDraftPayload(
      makeSection({ risks: [{ ...makeRisk("Schedule slips"), risk: " " }] }),
    );

    expect(payload.risks).toEqual([]);
  });

  it("includes a risk with all three required text fields", () => {
    const risk = makeRisk("Schedule slips");
    const payload = sectionToDraftPayload(makeSection({ risks: [risk] }));

    expect(payload.risks).toEqual([risk]);
    // Durable stableId round-trip is load-bearing (see the module doc
    // comment): a mapper that drops or regenerates it must fail here even
    // if a future refactor loosens the toEqual comparison above.
    expect(payload.risks[0]?.stableId).toBe(RISK_STABLE_ID);
  });

  it("includes a decision with all three required text fields, preserving stableId", () => {
    const decision = makeDecision({});
    const payload = sectionToDraftPayload(makeSection({ decisions: [decision] }));

    expect(payload.decisions).toEqual([decision]);
    expect(payload.decisions[0]?.stableId).toBe(DECISION_STABLE_ID);
  });

  it.each([
    ["text", " ".repeat(3)],
    ["owner", ""],
  ])("continues excluding a decision missing %s", (field, value) => {
    const payload = sectionToDraftPayload(
      makeSection({ decisions: [makeDecision({ [field]: value })] }),
    );

    expect(payload.decisions).toEqual([]);
  });

  it("saves a decision with a blank impact as an unfinished draft", () => {
    const decision = makeDecision({ impact: "\t" });
    const payload = sectionToDraftPayload(makeSection({ decisions: [decision] }));

    expect(payload.decisions).toEqual([{ ...decision, impact: null }]);
    expect(payload.decisions[0]?.stableId).toBe(DECISION_STABLE_ID);
  });

  it("produces a payload the draft save contract accepts", () => {
    const payload = sectionToDraftPayload(
      makeSection({
        risks: [{ ...makeRisk(""), stageNames: ["Development"] }],
        decisions: [{ ...makeDecision({ impact: "" }), stageNames: ["Development"] }],
      }),
    );

    const parsed = incompleteDraftSaveSchema.safeParse({
      ...payload,
      version: 1,
    });

    expect(parsed.error?.issues ?? []).toEqual([]);
  });
});

describe("weekly project fields", () => {
  const edit = { kind: "activity-status", activityId: PROJECT_ID } as const;
  const project = makeProjectFixture({ projectId: PROJECT_ID });

  it("saves both edits without turning a blocking risk into the author's mark", () => {
    const section = makeSection({
      projects: [
        {
          ...project,
          reportedStatus: "green",
          trafficLight: "red",
          linkedProducts: [{ productId: ITEM_ID, productName: "Portal" }],
        },
      ],
      risks: [{ ...makeRisk("Delay"), severity: "blocked" }],
    });
    const titled = applyDraftPatch(section, { ...edit, titleOverride: "Launch" });
    const updated = applyDraftPatch(titled, { ...edit, note: "On Friday" });
    const draft = sectionToDraftPayload(updated);
    const row = { projectId: PROJECT_ID, titleOverride: "Launch", note: "On Friday" };
    expect(updated.projects[0]).toEqual({ ...section.projects[0], ...row });
    expect(updated.activities).toEqual([]);
    expect(encodeDraftSaveComparisonKey(draft)).not.toBe(
      encodeDraftSaveComparisonKey(sectionToDraftPayload(titled)),
    );
    expect(draft.projectStatuses).toStrictEqual([row]);
    expect(incompleteDraftSaveSchema.parse({ ...draft, version: 1 }).projectStatuses).toEqual([
      row,
    ]);
    const submit = submitSectionSchema.parse(buildLeadSubmitPayload(draft, 2));
    expect(submit.projectStatuses).toStrictEqual([{ ...row, status: "green" }]);
  });

  it.each(["titleOverride", "note"] as const)("clears only %s and omits absent text", (field) => {
    const section = makeSection({ projects: [{ ...project, [field]: "Old" }] });
    const updated = applyDraftPatch(section, { ...edit, [field]: null });
    const draft = sectionToDraftPayload(updated);
    const row = { projectId: PROJECT_ID, [field]: null };
    expect(draft.projectStatuses).toStrictEqual([row]);
    expect(buildLeadSubmitPayload(draft, 2).projectStatuses).toStrictEqual([
      { ...row, status: "green" },
    ]);
  });

  it("keeps projects with another lead's stages out of the weekly editor", () => {
    const section = makeSection({
      projects: [
        {
          ...project,
          stageSet: [{ stageId: ITEM_ID, stageName: "Development", sortOrder: 1 }],
          trafficLight: "green",
          titleOverride: "Earlier",
          note: "Earlier note",
        },
      ],
    });
    const updated = applyDraftPatch(section, { ...edit, note: "New" });
    expect(updated.projects).toEqual(section.projects);
    expect(sectionToDraftPayload(updated).projectStatuses).toStrictEqual([
      { projectId: PROJECT_ID, status: "green" },
    ]);
  });

  it("keeps a legacy activity edit on the activity alone", () => {
    const section = makeSection({
      projects: [project],
      activities: [{ activityId: PROJECT_ID, activityName: "Hiring", status: null }],
    });
    const updated = applyDraftPatch(section, { ...edit, note: "Interview" });
    expect(updated.activities[0]?.note).toBe("Interview");
    expect(updated.projects).toEqual(section.projects);
  });
});

describe("activityStatuses projection shared by draft save and submit", () => {
  const ACTIVITY_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

  it("submits the drafted activity with the default mark, as only risks raise a status", () => {
    const section = makeSection({
      activities: [
        {
          activityId: ACTIVITY_ID,
          activityName: "Hiring",
          titleOverride: "Hiring pipeline",
          status: "yellow",
          note: "Two interviews",
          linkedProducts: [],
          derivedStatus: null,
        },
      ],
    });

    const draft = sectionToDraftPayload(section);
    const submit = buildLeadSubmitPayload(draft, 3);

    expect(draft.activityStatuses).toEqual([
      {
        activityId: ACTIVITY_ID,
        status: "yellow",
        titleOverride: "Hiring pipeline",
        note: "Two interviews",
      },
    ]);
    expect(submit.activityStatuses).toEqual([{ ...draft.activityStatuses?.[0], status: "green" }]);
  });

  it("applies the green default only at submit and keeps a null override", () => {
    const section = makeSection({
      activities: [
        {
          activityId: ACTIVITY_ID,
          activityName: "Hiring",
          status: null,
          linkedProducts: [],
          derivedStatus: null,
        },
      ],
    });

    const draft = sectionToDraftPayload(section);
    const submit = buildLeadSubmitPayload(draft, 3);

    expect(draft.activityStatuses?.[0]).toEqual({
      activityId: ACTIVITY_ID,
      status: null,
      titleOverride: null,
      note: null,
    });
    expect(submit.activityStatuses[0]).toEqual({
      activityId: ACTIVITY_ID,
      status: "green",
      titleOverride: null,
      note: null,
    });
  });
});

describe("countLocalOnlyRows", () => {
  it("counts a risk whose details are typed ahead of its name", () => {
    const section = makeSection({
      risks: [{ ...makeRisk("Schedule slips"), risk: "" }],
    });

    expect(sectionToDraftPayload(section).risks).toEqual([]);
    expect(countLocalOnlyRows(section)).toBe(1);
  });

  it("does not count a named risk that still misses its impact", () => {
    const section = makeSection({ risks: [makeRisk("")] });

    expect(sectionToDraftPayload(section).risks).toHaveLength(1);
    expect(countLocalOnlyRows(section)).toBe(0);
  });

  it("ignores fully blank rows and rows the payload already carries", () => {
    expect(
      countLocalOnlyRows(
        makeSection({
          risks: [{ ...makeRisk(""), risk: "", mitigation: "" }],
        }),
      ),
    ).toBe(0);
    expect(countLocalOnlyRows(makeSection({ risks: [makeRisk("Impact")] }))).toBe(0);
  });

  it("counts a partially typed decision", () => {
    const section = makeSection({
      decisions: [makeDecision({ owner: "", impact: "" })],
    });

    expect(sectionToDraftPayload(section).decisions).toEqual([]);
    expect(countLocalOnlyRows(section)).toBe(1);
  });

  it("counts a next commitment typed on a row with no result text", () => {
    const section = makeSection({
      items: [makeItem({ text: "", nextStepText: "Ask the vendor" })],
    });

    expect(sectionToDraftPayload(section).items).toEqual([]);
    expect(countLocalOnlyRows(section)).toBe(1);
  });

  it("does not treat a complete row without a next commitment as local-only", () => {
    const section = makeSection({ items: [makeItem({ nextStepText: null })] });

    expect(sectionToDraftPayload(section).items).toHaveLength(1);
    expect(countLocalOnlyRows(section)).toBe(0);
  });
});

// The server's safeText rejects these; a row carrying one must stay local like a
// blank row instead of failing the whole autosave for its valid neighbors.
const INVISIBLE_ONLY = ["\u200B", "\u200D", "\uFEFF", " \u200C ", "\u2060\u00AD"];

describe("invisible-only text follows the server visible-text rule", () => {
  it.each(INVISIBLE_ONLY)("keeps an item with %j local and saves its valid neighbor", (text) => {
    const payload = sectionToDraftPayload(
      makeSection({
        items: [makeItem({ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", text }), makeItem()],
      }),
    );

    expect(payload.items.map((item) => item.id)).toEqual([ITEM_ID]);
    expect(draftSaveSchema.safeParse({ ...payload, version: 1 }).success).toBe(true);
  });

  it.each(INVISIBLE_ONLY)("saves a %j detail as missing and keeps such a name local", (text) => {
    const section = makeSection({
      risks: [makeRisk(text)],
      decisions: [makeDecision({ impact: text })],
    });
    const payload = sectionToDraftPayload(section);

    expect(payload.risks.map((risk) => risk.impact)).toEqual([null]);
    expect(payload.decisions.map((d) => d.impact)).toEqual([null]);
    expect(countLocalOnlyRows(section)).toBe(0);

    const unnamed = makeSection({
      risks: [{ ...makeRisk("Schedule slips"), risk: text }],
      decisions: [makeDecision({ text })],
    });
    expect(sectionToDraftPayload(unnamed).risks).toEqual([]);
    expect(sectionToDraftPayload(unnamed).decisions).toEqual([]);
    expect(countLocalOnlyRows(unnamed)).toBe(2);
  });

  it("saves visible multilingual and combining text verbatim", () => {
    const text = "Отчёт 报告 👩‍💻 e\u0301";
    const payload = sectionToDraftPayload(makeSection({ items: [makeItem({ text })] }));

    expect(payload.items.map((item) => item.text)).toEqual([text]);
    expect(draftSaveSchema.safeParse({ ...payload, version: 1 }).success).toBe(true);
  });
});

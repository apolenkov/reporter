import { omitProperties } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../test-utils/expect-defined.js";
import { type EmailRenderInput, type RenderedEmail, renderEmail } from "./render-template";

const MOSCOW = "Europe/Moscow";
const renderEnglish = (input: EmailRenderInput): Promise<RenderedEmail> =>
  renderEmail(input, { locale: "en", timeZone: MOSCOW });
const renderRussian = (input: EmailRenderInput, timeZone = MOSCOW): Promise<RenderedEmail> =>
  renderEmail(input, { locale: "ru", timeZone });

// A brand snapshot travels with every email payload. The renderer reads
// it; the BullMQ enqueue path snapshots it from `OrganizationService.getPublic()`.
const organization = {
  shortName: "Demo",
  fullName: "Example Software Department",
};

const baseProps = {
  leadName: "Lead Alpha",
  reportPeriod: "2026-04-13 → 2026-04-19",
  deadlineIso: "2026-04-20T15:00:00.000Z",
  sectionUrl: "http://localhost:3000/lead/report?reportId=abc-123",
  organization,
};

const formattedDeadline = "Mon, Apr 20, 6:00 PM MSK";

describe('renderEmail — kind="deadline"', () => {
  it("renders non-empty html containing the lead name and section link", async () => {
    const out = await renderEnglish({ kind: "deadline", props: baseProps });

    expect(out.html).toBeTruthy();
    expect(out.html).toContain("Lead Alpha");
    expect(out.html).toContain("lead/report?reportId=abc-123");
    expect(out.html).toContain(formattedDeadline);
  });

  it("renders non-empty plaintext mirroring the html body", async () => {
    const out = await renderEnglish({ kind: "deadline", props: baseProps });

    expect(out.text).toBeTruthy();
    expect(out.text).toContain("Hi Lead Alpha");
    expect(out.text).toContain("http://localhost:3000/lead/report?reportId=abc-123");
    expect(out.text).toMatch(/April 13\s*–\s*19, 2026/u);
    expect(out.text).toContain(formattedDeadline);
  });

  it("states the exact deadline without assuming a policy offset", async () => {
    const out = await renderEnglish({ kind: "deadline", props: baseProps });

    expect(out.subject).toMatch(/^\[Demo\]/);
    expect(out.subject).toContain("April 13");
    expect(`${out.subject}\n${out.html}\n${out.text}`).not.toMatch(/24\s*(?:h|hours?)/i);
    expect(out.html).toContain(formattedDeadline);
    expect(out.text).toContain(formattedDeadline);
  });

  it("html and text are non-empty for minimal-length names", async () => {
    const out = await renderEnglish({
      kind: "deadline",
      props: { ...baseProps, leadName: "A", reportPeriod: "X" },
    });

    expect(out.html.length).toBeGreaterThan(50);
    expect(out.text.length).toBeGreaterThan(20);
  });
});

// T+2h escalation digest renders all late leads into ONE multipart email —
// never one email per lead.
describe('renderEmail — kind="escalation"', () => {
  const escalationProps = {
    headName: "Department Head",
    reportPeriod: "2026-04-13 → 2026-04-19",
    dashboardUrl: "https://example.test/head/dashboard",
    organization,
    lateLeads: [
      {
        leadName: "Lead Alpha",
        sectionTitle: "Backend section",
        deadlineIso: "2026-04-19T15:00:00.000Z",
        sectionUrl: "https://example.test/head/report/r1?authorId=alpha",
      },
      {
        leadName: "Lead Beta",
        sectionTitle: "Frontend section",
        deadlineIso: "2026-04-19T15:00:00.000Z",
        sectionUrl: "https://example.test/head/report/r1?authorId=beta",
      },
      {
        leadName: "Lead Gamma",
        sectionTitle: "Infra section",
        deadlineIso: "2026-04-19T15:00:00.000Z",
        sectionUrl: "https://example.test/head/report/r1?authorId=gamma",
      },
    ],
  };

  it("html aggregates ALL late leads into one body (digest, not per-lead)", async () => {
    const out = await renderEnglish({
      kind: "escalation",
      props: escalationProps,
    });

    expect(out.html).toContain("Lead Alpha");
    expect(out.html).toContain("Lead Beta");
    expect(out.html).toContain("Lead Gamma");
    expect(out.html).toContain("Department Head");
    expect(out.html).toMatch(/Late draft sections of the April 13\s*–\s*19, 2026 report/u);
  });

  it("plaintext mirrors the html digest with all lead names", async () => {
    const out = await renderEnglish({
      kind: "escalation",
      props: escalationProps,
    });

    expect(out.text).toContain("Lead Alpha");
    expect(out.text).toContain("Lead Beta");
    expect(out.text).toContain("Lead Gamma");
    expect(out.text).toContain("Department Head");
    expect(out.text).toContain(`Open the queue: ${escalationProps.dashboardUrl}`);
    for (const lead of escalationProps.lateLeads) {
      expect(out.text).toContain(lead.sectionUrl);
      expect(out.html).toContain(`href="${lead.sectionUrl}"`);
    }
    expect(out.html).toContain(`href="${escalationProps.dashboardUrl}"`);
    expect(out.html).toContain("Open the queue");
  });

  it("puts late lead links and the queue button in the digest", async () => {
    const out = await renderEnglish({ kind: "escalation", props: escalationProps });

    expect(out.html).toContain('class="email-button"');
    expect(out.html).toContain("Open the queue");
    expect(out.html).toContain("Lead Alpha</a>");
    expect(out.html).toContain("Lead Beta</a>");
    expect(out.html).toContain("Lead Gamma</a>");
  });

  it("still renders a digest stored before the links were added", async () => {
    const storedProps = omitProperties(escalationProps, ["dashboardUrl"]);
    const out = await renderEnglish({
      kind: "escalation",
      props: {
        ...storedProps,
        lateLeads: storedProps.lateLeads.map((lead) => omitProperties(lead, ["sectionUrl"])),
      },
    });

    expect(out.html).toContain("<strong>Lead Alpha</strong>");
    expect(out.html).not.toContain("<a ");
    expect(`${out.html}${out.text}`).not.toContain("undefined");
  });

  it("subject reports the late-lead count and the reported week", async () => {
    const out = await renderEnglish({
      kind: "escalation",
      props: escalationProps,
    });

    expect(out.subject).toMatch(/^\[Demo\]/);
    expect(out.subject).toMatch(/3 late sections of the April 13\s*–\s*19, 2026 report$/u);
  });

  it('subject pluralisation: 1 lead drops the trailing "s"', async () => {
    const out = await renderEnglish({
      kind: "escalation",
      props: {
        ...escalationProps,
        lateLeads: [expectDefined(escalationProps.lateLeads[0])],
      },
    });

    expect(out.subject).toContain("1 late section ");
    expect(out.subject).not.toContain("1 late sections");
  });

  it("keeps late leads in input order and uses the singular phrasing for one", async () => {
    const [alpha, beta] = escalationProps.lateLeads;
    const out = await renderEnglish({
      kind: "escalation",
      props: {
        ...escalationProps,
        lateLeads: [expectDefined(beta), expectDefined(alpha)],
      },
    });
    expect(out.html.indexOf("Lead Beta")).toBeLessThan(out.html.indexOf("Lead Alpha"));

    const single = await renderEnglish({
      kind: "escalation",
      props: { ...escalationProps, lateLeads: [expectDefined(alpha)] },
    });
    expect(single.html).toContain("The following lead has not submitted");
    expect(single.text).toContain("The following lead has not submitted");
  });
});

// Trust boundary: the HTML is rendered by the recipient's mail client, so
// every interpolated value must arrive escaped.
describe("renderEmail — HTML escaping of interpolated values", () => {
  const hostile = `<script>alert("x")</script>&'`;
  const escaped = "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;";
  const evilOrg = { shortName: hostile, fullName: hostile };

  const expectEscaped = (html: string, occurrences: number): void => {
    expect(html).not.toContain("<script>");
    expect(html).not.toContain(hostile);
    expect(html.split(escaped)).toHaveLength(occurrences + 1);
  };

  it("escapes every deadline field", async () => {
    const out = await renderEnglish({
      kind: "deadline",
      props: {
        leadName: hostile,
        reportPeriod: hostile,
        deadlineIso: "2026-04-20T15:00:00.000Z",
        sectionUrl: `http://localhost/?q=${hostile}`,
        organization: evilOrg,
      },
    });

    // leadName, reportPeriod, sectionUrl, shortName, fullName
    expectEscaped(out.html, 5);
    expect(out.html).toContain('href="http://localhost/?q=&lt;script');
  });

  it("escapes every escalation field", async () => {
    const hostileUrl = `http://localhost/?q=${hostile}`;
    const out = await renderEnglish({
      kind: "escalation",
      props: {
        headName: hostile,
        reportPeriod: hostile,
        dashboardUrl: hostileUrl,
        lateLeads: [
          {
            leadName: hostile,
            sectionTitle: hostile,
            deadlineIso: "2026-04-20T15:00:00.000Z",
            sectionUrl: hostileUrl,
          },
        ],
        organization: evilOrg,
      },
    });

    // reportPeriod in <title>, preview, heading and body, headName, leadName,
    // sectionTitle, dashboardUrl, sectionUrl, shortName, fullName
    expectEscaped(out.html, 11);
    expect(out.html).not.toContain("javascript:");
  });

  it("leaves the plaintext part unescaped", async () => {
    const out = await renderEnglish({
      kind: "escalation",
      props: {
        headName: "A & B",
        reportPeriod: "P",
        dashboardUrl: "https://example.test/head/dashboard",
        lateLeads: [
          {
            leadName: "L",
            sectionTitle: "S",
            deadlineIso: "2026-04-19",
            sectionUrl: "https://example.test/head/report/r1",
          },
        ],
        organization,
      },
    });

    expect(out.text).toContain("Hello A & B,");
    expect(out.text).toContain("Example Software Department");
  });
});

describe("renderEmail — section link scheme", () => {
  const deadline = (sectionUrl: string) =>
    renderEnglish({ kind: "deadline", props: { ...baseProps, sectionUrl } });
  const escalation = (dashboardUrl: string, sectionUrl: string) =>
    renderEnglish({
      kind: "escalation",
      props: {
        headName: "Department Head",
        reportPeriod: "2026-04-13 → 2026-04-19",
        dashboardUrl,
        lateLeads: [
          {
            leadName: "Lead Alpha",
            sectionTitle: "Backend section",
            deadlineIso: "2026-04-19T15:00:00.000Z",
            sectionUrl,
          },
        ],
        organization,
      },
    });

  it("rejects a non-http(s) section URL", async () => {
    await expect(deadline("javascript:alert(1)//x")).rejects.toThrow(/http/);
  });

  it("accepts an https section URL", async () => {
    const out = await deadline("https://example.com/lead/report");
    expect(out.html).toContain('href="https://example.com/lead/report"');
  });

  it("rejects a non-http(s) escalation queue or section URL", async () => {
    await expect(
      escalation("https://example.test/head/dashboard", "javascript:alert(1)//x"),
    ).rejects.toThrow(/http/);
    await expect(
      escalation("javascript:alert(1)//x", "https://example.test/head/report/r1"),
    ).rejects.toThrow(/http/);
  });

  it("escapes a hostile section URL in the escalation digest", async () => {
    const out = await escalation(
      "https://example.test/head/dashboard",
      'https://example.test/head/report/r1?x="<tag>"',
    );
    expect(out.html).toContain(
      'href="https://example.test/head/report/r1?x=&quot;&lt;tag&gt;&quot;"',
    );
  });
});

describe("renderEmail — responsive and brand layout", () => {
  it.each([
    ["deadline", { kind: "deadline", props: baseProps } as const],
    [
      "escalation",
      {
        kind: "escalation",
        props: {
          headName: "Department Head",
          reportPeriod: "2026-04-13 → 2026-04-19",
          dashboardUrl: "https://example.test/head/dashboard",
          lateLeads: [
            {
              leadName: "Lead Alpha",
              sectionTitle: "Backend section",
              deadlineIso: "2026-04-19T15:00:00.000Z",
              sectionUrl: "https://example.test/head/report/r1?authorId=alpha",
            },
          ],
          organization,
        },
      } as const,
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("gives the %s email a fluid card, brand green button and dark theme", async (_kind, input) => {
    const out = await renderEnglish(input);

    expect(out.html).toContain('name="viewport"');
    expect(out.html).toContain('name="color-scheme" content="light dark"');
    expect(out.html).toContain("@media (prefers-color-scheme: dark)");
    expect(out.html).toContain("max-width:36rem");
    expect(out.html).toContain("width:100%");
    expect(out.html).toContain("background-color:#006241");
    expect(out.html).not.toContain("#155dfc");
  });
});

describe("renderEmail — Russian", () => {
  const lead = {
    leadName: "Анна",
    sectionTitle: "Платформа",
    deadlineIso: "2026-04-19T15:00:00.000Z",
    sectionUrl: "https://example.test/head/report/r1?authorId=anna",
  };
  const digest = (count: number) =>
    renderRussian({
      kind: "escalation",
      props: {
        headName: "Ирина",
        reportPeriod: "2026-04-13 → 2026-04-19",
        dashboardUrl: "https://example.test/head/dashboard",
        lateLeads: Array.from({ length: count }, () => lead),
        organization,
      },
    });

  it("writes the reminder in Russian with the exact deadline", async () => {
    const out = await renderRussian({ kind: "deadline", props: baseProps });

    expect(out.subject).toBe(
      "[Demo] Напоминание: срок отправки раздела отчёта за 13–19 апреля 2026",
    );
    expect(out.html).toContain('<html lang="ru">');
    expect(out.html).toContain("Открыть мой раздел");
    expect(out.text).toContain("Здравствуйте, Lead Alpha!");
    expect(out.text).toContain("нужно отправить до пн, 20 апр., 18:00 МСК.");
    expect(`${out.subject}${out.text}`).not.toMatch(/reminder|deadline|section\b(?!=)/iu);
  });

  it("names the reported week and writes every deadline as the reminder does", async () => {
    const out = await digest(1);

    expect(out.subject).toContain("1 неотправленный раздел отчёта за 13–19 апреля 2026");
    expect(out.text).toContain("за 13–19 апреля 2026:");
    expect(out.text).toContain("Анна — Платформа (срок вс, 19 апр., 18:00 МСК)");
    expect(out.text).toContain("https://example.test/head/report/r1?authorId=anna");
    expect(out.text).toContain("Открыть очередь: https://example.test/head/dashboard");
    expect(out.html).toContain("(срок вс, 19 апр., 18:00 МСК)");
    expect(out.html).toContain("Открыть очередь");
    expect(`${out.html}${out.text}`).not.toContain("2026-04");
  });

  it("follows the organization's day and year across midnight", async () => {
    const newYear = {
      ...baseProps,
      reportPeriod: "2026-12-28 → 2027-01-03",
      deadlineIso: "2026-12-31T21:30:00.000Z",
    };
    const moscow = await renderRussian({ kind: "deadline", props: newYear });
    const utc = await renderRussian({ kind: "deadline", props: newYear }, "UTC");

    expect(moscow.text).toMatch(/28 декабря 2026\s*–\s*3 января 2027/u);
    expect(moscow.text).toContain("пт, 1 янв., 00:30 МСК");
    expect(utc.text).toContain("чт, 31 дек., 21:30 UTC");
  });

  it.each([
    [1, "1 неотправленный раздел"],
    [3, "3 неотправленных раздела"],
    [5, "5 неотправленных разделов"],
    [21, "21 неотправленный раздел"],
  ])("agrees the number %i with the noun", async (count, phrase) => {
    const out = await digest(count);
    expect(out.subject).toContain(phrase);
    expect(out.text).toContain(
      count === 1 ? "Этот лид ещё не отправил" : "Эти лиды ещё не отправили",
    );
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { pressBatch, repress } from "./batch.ts";
import { browserFixture } from "./browser.fixture.ts";
import { PAGE_PROBE, type PageProbe, SIGNATURE_ONLY } from "./pairwise/probe.ts";

const html = `<!doctype html><html><body>
  <button id="toggle" aria-pressed="false" onclick="window.clickCount=(window.clickCount||0)+1;this.setAttribute('aria-pressed',this.getAttribute('aria-pressed')==='true'?'false':'true')">shared alpha: inspect status</button>
</body></html>`;

describe.runIf(process.env.CRAWL_BROWSER_TESTS === "1")("native browser control identity", () => {
  let fixture: Awaited<ReturnType<typeof browserFixture>>;
  beforeAll(async () => {
    fixture = await browserFixture(html);
  }, 30_000);
  beforeEach(() => {
    fixture.open();
  });
  afterAll(async () => {
    await fixture.close();
  }, 30_000);

  it("never undoes a replacement action sharing the original label prefix", () => {
    const probe = fixture.browser.evaluate(PAGE_PROBE) as PageProbe;
    const control = probe.controls[0];
    expect(control).toBeDefined();
    if (!control) throw new Error("Missing fixture control");
    fixture.browser.evaluate(
      "document.querySelector('#toggle').textContent='shared beta: inspect status';window.clickCount=0;true",
    );

    repress(fixture.browser, control);

    expect(fixture.browser.evaluate("window.clickCount")).toBe(0);
  }, 30_000);

  it.each(["shared alpha: inspect status", `shared ${"shared ".repeat(20)}alpha: inspect status`])(
    "undoes the same available toggle with full label %s",
    (name) => {
      fixture.browser.evaluate(
        `document.querySelector('#toggle').textContent=${JSON.stringify(name)};true`,
      );
      const probe = fixture.browser.evaluate(PAGE_PROBE) as PageProbe;
      const control = probe.controls[0];
      if (!control) throw new Error("Missing fixture control");
      const baseline = fixture.browser.evaluate(SIGNATURE_ONLY);
      fixture.browser.evaluate("document.querySelector('#toggle').click();true");

      const restored = repress(fixture.browser, control);

      expect(restored).toBe(baseline);
      expect(fixture.browser.evaluate("window.clickCount")).toBe(2);
    },
    30_000,
  );

  it.each([
    [
      "native tag",
      "document.querySelector('#toggle').outerHTML='<div id=toggle role=button>shared alpha: inspect status</div>'",
    ],
    ["role", "document.querySelector('#toggle').setAttribute('role','link')"],
    ["disabled state", "document.querySelector('#toggle').disabled=true"],
    [
      "obstruction",
      "document.body.insertAdjacentHTML('beforeend','<div style=\"position:fixed;inset:0;z-index:100\">Cover</div>')",
    ],
  ])(
    "does not dispatch events when %s changes",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    (_label, change) => {
      const probe = fixture.browser.evaluate(PAGE_PROBE) as PageProbe;
      const control = probe.controls[0];
      if (!control) throw new Error("Missing fixture control");
      fixture.browser.evaluate(
        `${change};window.eventCount=0;document.querySelector('#toggle').addEventListener('pointerdown',()=>window.eventCount++);true`,
      );

      repress(fixture.browser, control);

      expect(fixture.browser.evaluate("window.eventCount")).toBe(0);
    },
    30_000,
  );

  it("does not use an empty original name as permission to press a named action", () => {
    fixture.browser.evaluate("window.clickCount=0;true");

    const probe = fixture.browser.evaluate(PAGE_PROBE) as PageProbe;
    const control = probe.controls[0];
    if (!control) throw new Error("Missing fixture control");
    repress(fixture.browser, { ...control, name: "" });

    expect(fixture.browser.evaluate("window.clickCount")).toBe(0);
  }, 30_000);

  it.each([
    [
      "zero-area",
      "document.querySelector('#toggle').style.width='0px';document.querySelector('#toggle').style.height='0px';document.querySelector('#toggle').style.padding='0px';document.querySelector('#toggle').style.border='none';document.querySelector('#toggle').textContent=''",
    ],
    [
      "clipped overflow",
      'document.body.innerHTML=\'<div style="overflow:hidden;width:0px;height:0px;"><button id="toggle" onclick="window.clickCount=(window.clickCount||0)+1">Toggle</button></div>\'',
    ],
    [
      "translated offscreen",
      "document.querySelector('#toggle').style.transform='translate(-9999px, -9999px)'",
    ],
    ["scale(0)", "document.querySelector('#toggle').style.transform='scale(0)'"],
  ])(
    "does not press %s control and reports invisible status",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    (_label, setup) => {
      fixture.browser.evaluate("window.clickCount=0;true");
      fixture.browser.evaluate(`${setup};true`);
      const outcome = pressBatch(
        fixture.browser,
        [
          {
            selector: "#toggle",
            tag: "button",
            role: "button",
            name: "Toggle",
            type: null,
            href: null,
            disabled: false,
            bounds: { x: 0, y: 0, width: 0, height: 0 },
            clipped: false,
            obstructedBy: null,
            selected: false,
            alternatives: [],
          },
        ],
        { budgetMs: 1000, maxQuietMs: 100, mode: "quick" },
      );
      expect(fixture.browser.evaluate("window.clickCount")).toBe(0);
      expect(outcome.results[0]?.status).toBe("invisible");
    },
    30_000,
  );

  it("does not treat an opacity:0 overlay as obstructing", () => {
    fixture.browser.evaluate("window.clickCount=0;true");
    fixture.browser.evaluate(
      "document.body.insertAdjacentHTML('beforeend','<div id=\"overlay\" style=\"position:fixed;inset:0;z-index:9999;opacity:0;background:black\"></div>');true",
    );
    const probe = fixture.browser.evaluate(PAGE_PROBE) as PageProbe;
    const control = probe.controls[0];
    if (!control) throw new Error("Missing fixture control");
    const outcome = pressBatch(fixture.browser, [control], {
      budgetMs: 1000,
      maxQuietMs: 100,
      mode: "quick",
    });
    expect(outcome.results[0]?.status).toBe("ok");
    expect(fixture.browser.evaluate("window.clickCount")).toBe(1);
  }, 30_000);
});

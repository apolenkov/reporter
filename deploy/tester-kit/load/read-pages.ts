// k6 read-only load against the tester stand: Lead and Head page loads after one SAML sign-in each.
//   LEAD_PW=... HEAD_PW=... k6 run deploy/tester-kit/load/read-pages.ts
// Passwords come from ~/.local/state/wr-tester/secrets.env (PW_LEAD1, PW_HEAD). BASE defaults to the stand.
import { check } from "k6";
import type { CookieJar, RefinedResponse } from "k6/http";
import http from "k6/http";
import type { ConstantVUsScenario, Options } from "k6/options";

const BASE = __ENV.BASE || "http://localhost:8080";
const DEFAULT_VUS = 20;
const OK = 200;
const VUS = Number(__ENV.VUS || DEFAULT_VUS);

export const options: Options = {
  scenarios: {
    pages: {
      executor: "constant-vus",
      vus: VUS,
      duration: __ENV.DURATION || "3m",
    } as unknown as ConstantVUsScenario,
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

type Cookies = ReturnType<CookieJar["cookiesForURL"]>;

// Sign-in pages and redirects are text; any other body matches nothing.
const text = (body: unknown): string => (typeof body === "string" ? body : "");

function field(pattern: RegExp, body: unknown): string {
  const value = pattern.exec(text(body))?.[1];
  if (value === undefined) {
    throw new Error(`No ${pattern.source} in the sign-in page`);
  }
  return value;
}

function signIn(user: string, password: string): Cookies {
  const jar = new http.CookieJar();
  const form = http.get(`${BASE}/auth/saml/login`, { jar });
  const action = field(/action="([^"]+)"/u, form.body).replaceAll("&amp;", "&");
  const post = http.post(action, { username: user, password }, { jar });
  const response = field(/name="SAMLResponse" value="([^"]+)"/u, post.body);
  const relay = /name="RelayState" value="([^"]*)"/u.exec(text(post.body));
  http.post(
    `${BASE}/auth/saml/callback`,
    { SAMLResponse: response, RelayState: relay?.[1] ?? "" },
    { jar },
  );
  return jar.cookiesForURL(BASE);
}

const password = (name: string): string => __ENV[name] ?? "";

export function setup(): Record<"head" | "lead", Cookies> {
  return {
    lead: signIn("lead1@weeklyreport.local", password("LEAD_PW")),
    head: signIn("head@weeklyreport.local", password("HEAD_PW")),
  };
}

const PAGES = {
  lead: ["/reporter/report", "/reports/latest", "/reports/trends"],
  head: ["/head/dashboard", "/reports", "/reports/trends"],
};

export default function readPages(cookies: ReturnType<typeof setup>): void {
  const role = __VU % 2 === 0 ? "lead" : "head";
  const jar = new http.CookieJar();
  for (const [name, values] of Object.entries(cookies[role])) {
    jar.set(BASE, name, values[0] ?? "");
  }
  for (const path of PAGES[role]) {
    const result: RefinedResponse<"text"> = http.get(`${BASE}${path}`, { jar });
    check(result, { [`${path} 200`]: (r) => r.status === OK });
  }
}

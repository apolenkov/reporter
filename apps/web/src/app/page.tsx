import { Literata } from "next/font/google";
import type { JSX } from "react";

import { getOrgPublic } from "../shared/server/organization/get-org-public";
import { pageMetadata } from "../shared/server/organization/page-metadata";
import { LoginPageClient } from "./login-page-roles/login-page.client";

export const generateMetadata = pageMetadata("login");

// Only this page uses the display serif, so other routes do not load it.
// Literata has Cyrillic glyphs for the Russian headings.
const literata = Literata({
  display: "swap",
  subsets: ["cyrillic", "latin"],
  variable: "--font-literata",
});

// Server-fetch org so SSR HTML and client first paint match.
export default async function LoginPage(): Promise<JSX.Element> {
  const initialOrg = await getOrgPublic();
  return (
    <div className={`${literata.variable} contents`}>
      <LoginPageClient initialOrg={initialOrg} />
    </div>
  );
}

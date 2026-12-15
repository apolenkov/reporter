import type { JSX } from "react";

import { getOrgPublic } from "../shared/server/organization/get-org-public";
import { LoginPageClient } from "./login-page-roles/login-page.client";

// Server-fetch org so SSR HTML and client first paint match.
export default async function LoginPage(): Promise<JSX.Element> {
  const initialOrg = await getOrgPublic();
  return <LoginPageClient initialOrg={initialOrg} />;
}

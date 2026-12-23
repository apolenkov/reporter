import "server-only";

import { headers } from "next/headers";

/** True only for a full document request (a fresh page load), never for an RSC navigation. */
export async function isDocumentNavigation(): Promise<boolean> {
  const headersStore = await headers();
  return headersStore.get("sec-fetch-dest") === "document";
}

function trimBaseUrl(baseUrl: string): string {
  return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

export function buildLeadReportUrl(baseUrl: string, reportId: string): string {
  return `${trimBaseUrl(baseUrl)}/lead/report/${encodeURIComponent(reportId)}`;
}

export function buildHeadDashboardUrl(baseUrl: string): string {
  return `${trimBaseUrl(baseUrl)}/head/dashboard`;
}

export function buildHeadSectionUrl(baseUrl: string, reportId: string, leadId: string): string {
  return `${trimBaseUrl(baseUrl)}/head/report/${encodeURIComponent(reportId)}?authorId=${encodeURIComponent(leadId)}`;
}

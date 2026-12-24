// Which sections the report body opens (default submitted-only). Never a server
// query or read gate — header counts and the list still cover all sections.
export type SubmissionFilter = "submitted" | "all";

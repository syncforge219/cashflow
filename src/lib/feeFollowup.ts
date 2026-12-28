/** Logging a fee follow-up call: who may do it, and which fields it is allowed to change. */

const FOLLOWUP_KEYS = new Set([
  "feeFollowup",
  "lastFollowupDate",
  "lastFollowupNotes",
  "nextFollowupDate",
  "ptpDate",
  "ptpAmount",
]);

// Same roles the Pending Collection API lets in
const FOLLOWUP_ROLE_KEYWORDS = [
  "admin", "director", "manager", "centre", "center", "head", "branch",
  "counsellor", "counselor", "sales", "crm", "cfo", "finance", "teacher", "faculty", "developer",
];

/** True when a request only logs a follow-up and touches nothing else on the student. */
export function isFollowupOnlyUpdate(body: any): boolean {
  return Boolean(body?.feeFollowup) && Object.keys(body).every((k) => FOLLOWUP_KEYS.has(k));
}

export function canLogFeeFollowup(role: unknown): boolean {
  const r = String(role || "").toLowerCase().trim();
  return !r.includes("marketing") && FOLLOWUP_ROLE_KEYWORDS.some((k) => r.includes(k));
}

/** Brand-restricted users may only follow up students of their own brand(s). */
export function isOutsideBrandScope(role: unknown, brandScope: unknown, studentBrand: unknown): boolean {
  const r = String(role || "").toLowerCase();
  if (["admin", "super admin", "super_admin", "director"].includes(r) || /cfo|finance/.test(r)) return false;
  const scopes = String(brandScope || "").split(/[,/|]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (scopes.length === 0 || scopes.some((s) => ["all", "all brands", "all_brands", "global", "*"].includes(s))) return false;
  const brand = String(studentBrand || "").trim().toLowerCase();
  return Boolean(brand) && !scopes.includes(brand);
}

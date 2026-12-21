/**
 * Team review (21 Dec): the sample backend refuses the same roles as the real one, so a page a role may not open
 * shows the same "Couldn't load this · requires role manager" panel with sample data as with real data. The roles
 * are the "Who:" lines of the hand-off document (docs/handoff/CRM_API.md, 17 Dec); only the pages' GET calls.
 */
import { currentUser, problem } from "./demo-store";

type Role = "sales" | "manager" | "md" | "admin";

const STAFF_ADMINS: Role[] = ["admin", "manager", "md"];
const MANAGERS: Role[] = ["manager", "md"];

const GET_RULES: [RegExp, Role[]][] = [
  // GET /v1/inbox: everyone, admin included (the document). The real backend refuses the admin: a backend bug (21 Dec).
  [/^\/v1\/settings/, STAFF_ADMINS],
  [/^\/v1\/feature-flags/, STAFF_ADMINS],
  [/^\/v1\/admin\//, STAFF_ADMINS],
  [/^\/v1\/company$/, STAFF_ADMINS],
  [/^\/v1\/users/, STAFF_ADMINS],
  [/^\/v1\/texts/, STAFF_ADMINS],
  [/^\/v1\/catalogue\/(workbook|imports|erp-items)/, STAFF_ADMINS],
  [/^\/v1\/catalogue\/erp-costs/, MANAGERS],
  [/^\/v1\/dashboard\/summary$/, MANAGERS],
  [/^\/v1\/dashboards\/manager$/, MANAGERS],
  [/^\/v1\/deleted/, MANAGERS],
  [/^\/v1\/approvals$/, MANAGERS],
  [/^\/v1\/quotes\/outdated$/, MANAGERS],
  [/^\/v1\/products\/unpriced$/, MANAGERS],
  [/^\/v1\/fx-rates/, MANAGERS],
  [/^\/v1\/dashboards\/md$/, ["md"]],
  [/^\/v1\/quote-versions\/[^/]+\/costs$/, ["md"]],
];

/** The refusal for a role without access, or null when the call may go on. One wording everywhere (team review, 21 Dec). */
export function refusedForRole(method: string, pathname: string): Response | null {
  const role = currentUser()?.role as Role | undefined;
  if (method !== "GET" || !role) return null;
  const allowed = GET_RULES.find(([pattern]) => pattern.test(pathname))?.[1];
  if (!allowed || allowed.includes(role)) return null;
  return problem(403, "requires role manager");
}

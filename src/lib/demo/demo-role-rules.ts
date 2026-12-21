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
  // The real backend refuses the admin here ("requires role manager"), although the document allows it (21 Dec).
  [/^\/v1\/inbox$/, ["sales", "manager", "md"]],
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

/** The real backend's refusal for a role without access, or null when the call may go on. */
export function refusedForRole(method: string, pathname: string): Response | null {
  const role = currentUser()?.role as Role | undefined;
  if (method !== "GET" || !role) return null;
  const allowed = GET_RULES.find(([pattern]) => pattern.test(pathname))?.[1];
  if (!allowed || allowed.includes(role)) return null;
  return problem(403, `requires role ${allowed.includes("manager") ? "manager" : allowed[0]}`);
}

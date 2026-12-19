/**
 * The roles the backend puts in the token (SRS §3). The backend enforces every rule.
 */
export type Role = "sales" | "manager" | "md" | "admin" | "content_editor";

export const ROLE_LABEL: Record<Role, string> = {
  sales: "Sales",
  manager: "Manager",
  md: "MD",
  admin: "Admin",
  content_editor: "Content editor",
};

export type Permission =
  | "SEE_ALL_DEALS"
  | "LIST_STAFF"
  | "REASSIGN_DEALS"
  | "APPROVE_QUOTES"
  | "LIST_APPROVALS"
  | "TOGGLE_AI"
  | "REOPEN_DEALS"
  | "TAKE_OVER_DEALS"
  | "CONFIRM_PAYMENT"
  | "UPDATE_ORDERS"
  | "CANCEL_ORDERS"
  | "EDIT_PRODUCTS"
  | "EDIT_PRICES"
  | "SET_STOCK"
  | "SEE_MANAGER_BOARD"
  | "SEE_MD_BOARD"
  | "OPEN_SETTINGS"
  | "SEE_FX"
  | "DECIDE_MATERIAL_PRICES"
  | "MANAGE_USERS"
  | "EDIT_CHANNELS"
  | "SET_KILL_SWITCH"
  | "SET_SPECIAL_PRICE"
  | "USE_WORKBOOK"
  | "EDIT_COMPANY"
  | "EDIT_TEXTS"
  | "EDIT_TEMPLATES"
  | "CREATE_DEALS"
  | "TAKE_OVER_CHANNELS"
  | "PAUSE_FOLLOWUPS"
  | "REFRESH_QUOTES"
  | "DECLINE_SPECIAL_PRICE"
  | "ERASE_BUYERS"
  | "REPRICE_QUOTES"
  | "SEE_ERP_ITEMS"
  | "SET_FOR_SALE"
  | "SEE_ERP_COSTS"
  | "EDIT_DEAL_LINES"
  | "MAKE_FINAL_QUOTE"
  | "SEE_UNPRICED"
  | "DELETE_RECORDS"
  | "DELETE_USERS"
  | "SEE_DELETED"
  | "EDIT_BUYER_DETAILS";

/**
 * 18 Dec (team decision): the CRM hides almost nothing by role; the backend decides what each role may do. The
 * exceptions: a salesperson has no Settings at all (the menu item and the page) and no manager / MD dashboard cards.
 */
const HIDDEN_FROM: Partial<Record<Permission, Role[]>> = {
  OPEN_SETTINGS: ["sales"],
  SEE_MANAGER_BOARD: ["sales"],
  SEE_MD_BOARD: ["sales"],
};

/**
 * 19 Dec walk-through (2.5, 2.6): the lists and tools only some roles may use, by the "Who" line of CRM_API.md. For
 * any other role the screen neither calls them (no 403 in the console, no unexplained empty box) nor shows them.
 */
const ONLY: Partial<Record<Permission, Role[]>> = {
  LIST_STAFF: ["admin", "manager", "md"], // GET /v1/users (a salesperson's colleagues: GET /v1/users/backups)
  LIST_APPROVALS: ["manager", "md"], // GET /v1/approvals (a salesperson sees their own on the deal)
  SEE_ERP_ITEMS: ["manager", "admin", "md"], // GET /v1/catalogue/erp-items
  SEE_ERP_COSTS: ["manager", "md"], // GET /v1/catalogue/erp-costs (#92: costs for the manager and the MD only)
  SEE_UNPRICED: ["manager", "md"], // GET /v1/products/unpriced
  REPRICE_QUOTES: ["manager", "md"], // GET /v1/quotes/outdated
  EDIT_PRODUCTS: ["manager", "md"], // POST /v1/products (Add product)
  USE_WORKBOOK: ["manager", "md"], // the catalogue's import tools
  SEE_MANAGER_BOARD: ["manager", "md"], // GET /v1/dashboards/manager
  SEE_MD_BOARD: ["md"], // GET /v1/dashboards/md
};

export function can(role: Role, permission: Permission): boolean {
  const only = ONLY[permission];
  if (only) return only.includes(role);
  return !HIDDEN_FROM[permission]?.includes(role);
}

/** The role from the API as one we know, for its label; anything unexpected shows as Sales. */
export function toRole(value: string): Role {
  return value in ROLE_LABEL ? (value as Role) : "sales";
}

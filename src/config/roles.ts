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

export function can(role: Role, permission: Permission): boolean {
  return !HIDDEN_FROM[permission]?.includes(role);
}

/** The role from the API as one we know, for its label; anything unexpected shows as Sales. */
export function toRole(value: string): Role {
  return value in ROLE_LABEL ? (value as Role) : "sales";
}

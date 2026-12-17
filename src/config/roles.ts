/**
 * The roles the backend puts in the token (SRS §3). The backend enforces every rule; this only hides buttons.
 * content_editor (18 Nov) works in the CMS only: the CRM shows them no deal screens.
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

const PERMISSIONS: Record<Permission, Role[]> = {
  SEE_ALL_DEALS: ["manager", "md", "admin"],
  // #216 / #217 / #297 (16 Dec): a buyer's phone, email or Telegram id, corrected by staff (Admin / IT: 403)
  EDIT_BUYER_DETAILS: ["sales", "manager", "md"],
  LIST_STAFF: ["manager", "md", "admin"],
  REASSIGN_DEALS: ["manager", "md"],
  APPROVE_QUOTES: ["sales", "manager", "md"],
  LIST_APPROVALS: ["manager", "md"],
  // POST /v1/deals/{id}/ai (D65): pausing the AI takes over every buyer channel. "The salesperson, manager or MD" (and admin).
  TOGGLE_AI: ["sales", "manager", "md", "admin"],
  REOPEN_DEALS: ["manager", "md"],
  TAKE_OVER_DEALS: ["manager", "md"], // #168 (16 Dec): the manager too; hand back: the one who took it, or the MD
  // Payment and WON are human, MFA steps (§15): not for admin.
  CONFIRM_PAYMENT: ["sales", "manager", "md"],
  // PATCH /v1/deals/orders/{id} "Who: sales, manager, md": the deal's salesperson updates their own orders (the
  // backend only lists and allows a salesperson's own deals' orders).
  UPDATE_ORDERS: ["sales", "manager", "md"],
  // "cancelling an order is not in the SRS's salesperson list, so it stays with the manager / MD".
  CANCEL_ORDERS: ["manager", "md"],
  // D22: the CRM-owned product fields; price tiers and the Excel import also allow admin.
  EDIT_PRODUCTS: ["manager", "md"],
  EDIT_PRICES: ["manager", "admin", "md"],
  SET_STOCK: ["manager", "admin", "md"],
  SEE_MANAGER_BOARD: ["manager", "md"],
  SEE_MD_BOARD: ["md"],
  OPEN_SETTINGS: ["manager", "admin", "md"],
  SEE_FX: ["manager", "md"],
  DECIDE_MATERIAL_PRICES: ["manager", "md"],
  // CRM_API.md "Who: admin, md" for add, edit, reset-mfa and unlock (/v1/users).
  MANAGE_USERS: ["admin", "manager", "md"], // 4 Dec: the manager manages users (not the admin's or MD's account)
  EDIT_CHANNELS: ["admin", "manager", "md"], // #168 (16 Dec): the manager too (with the two-step sign-in)
  SET_KILL_SWITCH: ["admin", "manager", "md"], // #168 / #278 (16 Dec): the manager too
  // 18 Nov (§12, §5.1–5.3).
  SET_SPECIAL_PRICE: ["manager", "md"],
  USE_WORKBOOK: ["manager", "md", "admin"],
  EDIT_COMPANY: ["manager", "md", "admin"],
  EDIT_TEXTS: ["manager", "md"],
  EDIT_TEMPLATES: ["manager", "md", "admin"],
  // 2 Dec (CRM_API.md "1 Dec decisions"): a deal entered by hand; take over or hand back the AI per channel; follow-ups.
  CREATE_DEALS: ["sales", "manager", "md"], // the backend refuses Admin / IT on deals (403)
  TAKE_OVER_CHANNELS: ["sales", "manager", "md", "admin"],
  PAUSE_FOLLOWUPS: ["sales", "manager", "md", "admin"],
  // "Keep refreshing this quote", declining a special price and deleting a buyer's data: manager or MD (the last two with MFA).
  REFRESH_QUOTES: ["manager", "md"],
  DECLINE_SPECIAL_PRICE: ["manager", "md"],
  ERASE_BUYERS: ["manager", "md"],
  // D64: the quotes with outdated prices after a price-list change, re-priced with one click (MFA).
  REPRICE_QUOTES: ["manager", "md"],
  // WP-D12: the ERP items (no cost), the manager's for-sale switch (#80), and the ERP costs (#112, MFA).
  SEE_ERP_ITEMS: ["manager", "admin", "md"],
  SET_FOR_SALE: ["manager", "md"],
  SEE_ERP_COSTS: ["manager", "md"],
  // 4 Dec (Bug_Fix_1 §1.1): add, edit or delete a deal's product lines; the backend refuses Admin / IT on deals.
  EDIT_DEAL_LINES: ["sales", "manager", "md"],
  // #138 (CRM-09): the worst case only, when the AI could not make the final quote; Admin / IT get 403.
  MAKE_FINAL_QUOTE: ["sales", "manager", "md"],
  // #126: every product must have a price; the list of those that can't be quoted yet.
  SEE_UNPRICED: ["manager", "md"],
  // 4 Dec (Bug_Fix_1 §1.4): every delete is soft. Deals, contacts, companies, products and tasks: manager / MD (MFA);
  // users: admin, manager, MD (MFA). The Deleted items page and Restore: manager / MD.
  DELETE_RECORDS: ["manager", "md"],
  DELETE_USERS: ["admin", "manager", "md"],
  SEE_DELETED: ["manager", "md"],
};

export function can(role: Role, permission: Permission): boolean {
  return PERMISSIONS[permission].includes(role);
}

/** The role from the API as one we know; anything unexpected gets the narrowest view. */
export function toRole(value: string): Role {
  return value in ROLE_LABEL ? (value as Role) : "sales";
}

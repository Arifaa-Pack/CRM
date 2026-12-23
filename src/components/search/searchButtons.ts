import type { Section } from "@/components/search/searchIndex";

/**
 * Global search (team, 24 Dec): the action buttons of every page, so "mark lost" or "export" finds the button and where
 * it is. A button inside one record (a deal, a product) opens the list where that record is picked. Buttons on every
 * form (Save, Cancel, Close, Show more) are left out: they would match everywhere.
 */
const deal = (items: Section["items"], permission?: Section["permission"]): Section => ({ where: "Leads → a deal", href: "/pipeline", isButtons: true, permission, items });

export const BUTTON_SECTIONS: Section[] = [
  deal([
    ["Move to Won", undefined, "won win close deal stage"],
    ["Mark lost", undefined, "lost lose close deal"],
    ["Move to", undefined, "stage jump next"],
    ["Add product", undefined, "line item quote product"],
    ["Request quote", undefined, "ask quote ai"],
    ["Manual quote", undefined, "quote by hand"],
    ["Revise", undefined, "change quote edit"],
    ["Open PDF", undefined, "quote pdf view"],
    ["Download PDF", undefined, "quote pdf save"],
    ["Make final quote", undefined, "final quote"],
    ["Record payment", undefined, "paid payment money"],
    ["Call", undefined, "phone ring buyer"],
    ["Mark done", undefined, "task complete finish"],
    ["Delete deal", undefined, "remove"],
  ]),
  deal([["Special price", undefined, "discount offer lower price"]], "SET_SPECIAL_PRICE"),
  deal([["Reopen", undefined, "open again lost"]], "REOPEN_DEALS"),
  deal([["Approve", undefined, "accept quote approval"], ["Ask for correction", undefined, "correct fix quote"], ["Reject", undefined, "decline quote"]], "APPROVE_QUOTES"),
  deal([["Take over", undefined, "takeover handle myself"], ["Hand back", undefined, "return ai"]], "TAKE_OVER_DEALS"),
  deal([["Pause AI", undefined, "stop ai assistant bot"]], "TOGGLE_AI"),
  deal([["Pause follow-ups", undefined, "follow up stop"]], "PAUSE_FOLLOWUPS"),
  deal([["Reassign", undefined, "owner salesperson change"]], "REASSIGN_DEALS"),
  { where: "Leads", href: "/pipeline", isButtons: true, permission: "CREATE_DEALS", items: [["New deal", undefined, "add lead create"]] },
  { where: "Leads", href: "/pipeline", isButtons: true, items: [["Clear filters", undefined, "reset filter"]] },
  { where: "Leads", href: "/pipeline", isButtons: true, items: [["Export (CSV / Excel)", undefined, "download csv excel xlsx export list"]] },
  { where: "Catalog", href: "/products?view=PRODUCTS", isButtons: true, items: [["Export (CSV / Excel)", undefined, "download csv excel xlsx export list"]] },
  { where: "Contacts", href: "/contacts", isButtons: true, items: [["Export (CSV / Excel)", undefined, "download csv excel xlsx export list"]] },
  { where: "Orders", href: "/orders", isButtons: true, items: [["Export (CSV / Excel)", undefined, "download csv excel xlsx export list"]] },
  { where: "Inventory", href: "/stock", isButtons: true, items: [["Export (CSV)", undefined, "download csv export list"]] },
  { where: "Inbox", href: "/inbox", isButtons: true, items: [["Mark done", undefined, "task complete"], ["Open deal", undefined, "go deal"]] },
  { where: "Requests", href: "/requests", isButtons: true, items: [["Start working on this", undefined, "claim start request"], ["Revise quote", undefined, "change quote"], ["Decline", undefined, "reject request"]] },
  { where: "Orders → an order", href: "/orders", isButtons: true, permission: "UPDATE_ORDERS", items: [["Confirm order step", undefined, "next status shipped delivered"]] },
  { where: "Orders → an order", href: "/orders", isButtons: true, permission: "CANCEL_ORDERS", items: [["Cancel order", undefined, "stop order"]] },
  { where: "Inventory", href: "/stock", isButtons: true, permission: "SET_STOCK", items: [["Edit", undefined, "stock change quantity"]] },
  { where: "Catalog", href: "/products?view=PRODUCTS", isButtons: true, permission: "EDIT_PRODUCTS", items: [["Add product", undefined, "new product create"]] },
  { where: "Catalog → a product", href: "/products?view=PRODUCTS", isButtons: true, permission: "EDIT_PRICES", items: [["Add tier", undefined, "price tier new"], ["Edit tier", undefined, "price change"], ["Remove tier", undefined, "delete price"]] },
  { where: "Catalog → a product", href: "/products?view=PRODUCTS", isButtons: true, items: [["Show old prices", undefined, "history previous"], ["Delete product", undefined, "remove"]] },
  { where: "Catalog → Reprice", href: "/products?view=REPRICE", isButtons: true, permission: "REPRICE_QUOTES", items: [["Re-price all", undefined, "reprice update quotes"], ["Re-price this quote", undefined, "reprice update"]] },
  { where: "Contacts → Companies", href: "/contacts", isButtons: true, items: [["Edit company", undefined, "change company"]] },
  { where: "My account", href: "/account", isButtons: true, items: [["Change password", undefined, "password reset"]] },
  { where: "Settings → Users", href: "/settings?tab=users", settingsTab: "users", isButtons: true, items: [["Add user", "users", "new user"], ["Unlock", "users", "locked"], ["Reset authenticator", "users", "2fa mfa"], ["New one-time password", "users", "password"]] },
  { where: "Settings → Prices", href: "/settings?tab=prices", settingsTab: "prices", isButtons: true, items: [["Set a rate", "prices", "currency exchange fx"]] },
  { where: "Settings → Channels", href: "/settings?tab=channels", settingsTab: "channels", isButtons: true, items: [["Add a number or address", "channel-numbers", "new channel whatsapp email"], ["Add a template", "channel-templates", "new template meta"]] },
  { where: "Settings → Message texts", href: "/settings?tab=texts", settingsTab: "texts", isButtons: true, items: [["Translate missing", "texts", "translate languages"], ["Back to built-in", "texts", "reset text"]] },
  { where: "Settings → Company", href: "/settings?tab=company", settingsTab: "company", isButtons: true, items: [["Upload logo", "company-logo", "logo image replace"], ["Remove logo", "company-logo", "delete logo"]] },
  { where: "Settings → Deleted items", href: "/settings?tab=deleted", settingsTab: "deleted", isButtons: true, items: [["Restore", "deleted", "undelete bring back"]] },
];

/** Sample answers for contacts, companies, products, price list, stock and exports (CRM_API.md §20.6–20.12). */
import type { Schemas } from "@/lib/api/client";
import { getRecords } from "./demo-records";
import type { Handler } from "./demo-routes";
import { type Body, canSee, currentUser, getState, json, nowIso, problem, summaryOf } from "./demo-store";

type Change = Schemas["kx__crm__api__screens__ChangeOut"];

let nextId = 1;
const newId = () => `00000000-0000-4000-f000-${String(nextId++).padStart(12, "0")}`;
const matches = (needle: string | null, ...values: (string | null)[]) => !needle || values.some((value) => value?.toLowerCase().includes(needle.toLowerCase()));
const page = <T,>(items: T[]) => json({ items, next_cursor: null });

/** §3 every change is logged, with the old and the new value. */
function logChange(action: string, entityType: string, entityId: string, before: Body | null, after: Body | null) {
  const change: Change = { at: nowIso(), actor_type: "staff", actor_id: currentUser()?.id ?? "", action, entity_type: entityType, entity_id: entityId, before, after };
  getRecords().changes.unshift(change);
}

/** Only the fields that change, as before / after. */
function diff(target: Body, patch: Body): [Body, Body] {
  const keys = Object.keys(patch).filter((key) => patch[key] !== undefined && target[key] !== patch[key]);
  return [Object.fromEntries(keys.map((key) => [key, target[key]])), Object.fromEntries(keys.map((key) => [key, patch[key]]))];
}

/** A list as a CSV download. Sample data can't build Excel files, so both formats come back as CSV. */
function csv(name: string, rows: Body[]) {
  const headers = Object.keys(rows[0] ?? {});
  const cell = (value: unknown) => `"${String(typeof value === "object" && value !== null ? JSON.stringify(value) : (value ?? "")).replace(/"/g, '""')}"`;
  const text = [headers.join(","), ...rows.map((row) => headers.map((header) => cell(row[header])).join(","))].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${name}.csv"` } });
}

// ---------- #216 / #217 / #297: a buyer's phone, email and Telegram id, corrected by staff ----------
type Contact = Schemas["ContactRow"];
type DetailKind = "phone" | "email" | "telegram_chat_id";
const DETAIL_KINDS: DetailKind[] = ["phone", "email", "telegram_chat_id"];
const DETAIL_NAME: Record<DetailKind, string> = { phone: "phone", email: "email", telegram_chat_id: "Telegram id" };
/** What each sample contact had before (expired, with the note), newest first. */
const expiredOf = new Map<string, Schemas["ExpiredDetailOut"][]>();

const detailOf = (contact: Contact, kind: DetailKind) => (kind === "phone" ? (contact.phone_e164 ?? contact.whatsapp_e164) : kind === "email" ? contact.email : contact.telegram_chat_id) ?? null;
function setDetail(contact: Contact, kind: DetailKind, value: string | null) {
  if (kind === "phone") Object.assign(contact, { phone_e164: value, whatsapp_e164: value });
  else if (kind === "email") contact.email = value;
  else contact.telegram_chat_id = value;
  // the deal page shows the same buyer
  const deal = getState().deals.find((item) => item.contact.id === contact.id);
  if (deal) Object.assign(deal.contact, kind === "phone" ? { phone_e164: value, whatsapp_e164: value } : { [kind]: value });
}
const holderOf = (kind: DetailKind, value: string, except: string) => getRecords().contacts.find((contact) => contact.id !== except && detailOf(contact, kind) === value);
function expire(contact: Contact, kind: DetailKind, note: string, newContactId: string | null) {
  const value = detailOf(contact, kind);
  if (!value) return;
  const entry = { kind, value, note, new_contact_id: newContactId, by_user_id: currentUser()?.id ?? null, at: nowIso() };
  expiredOf.set(contact.id, [entry, ...(expiredOf.get(contact.id) ?? [])]);
}
const withHistory = (contact: Contact) => ({ ...contact, expired_details: expiredOf.get(contact.id) ?? [] });

const tierRows = () => {
  const { tiers, products } = getRecords();
  return tiers.map((tier) => ({ sku: products.find((product) => product.id === tier.product_id)?.sku, min_qty: tier.min_qty, max_qty: tier.max_qty, list_price: tier.list_price, min_price: tier.min_price, currency: tier.currency }));
};

/** A salesperson exports only the deals and orders (and contacts) of their own deals (§20.12). */
function exportRows(entity: string): Body[] {
  const records = getRecords();
  const visibleDealIds = new Set(getState().deals.filter(canSee).map((deal) => deal.id));
  if (entity === "deals") return getState().deals.filter(canSee).map(summaryOf);
  if (entity === "orders") return getState().orders.filter((order) => visibleDealIds.has(order.deal_id));
  if (entity === "contacts") return records.contacts.filter((contact) => getState().deals.some((deal) => deal.contact.id === contact.id && visibleDealIds.has(deal.id)));
  if (entity === "companies") return records.companies;
  return records.products.map(({ spec, ...product }) => ({ ...product, spec }));
}

function withTier(handle: (tier: Schemas["PriceTierOut"], body: Body) => Response): Handler {
  return ([id], body) => {
    const tier = getRecords().tiers.find((item) => item.id === id);
    return tier ? handle(tier, body) : problem(404, "Price tier not found");
  };
}

export const RECORD_ROUTES: [string, RegExp, Handler][] = [
  // ---------- Contacts and companies (§20.6) ----------
  ["GET", /^\/v1\/contacts$/, (_, __, query) => {
    const q = query.get("q");
    const ownContactIds = new Set(getState().deals.filter(canSee).map((deal) => deal.contact.id));
    return page(getRecords().contacts.filter((contact) => ownContactIds.has(contact.id) && matches(q, contact.full_name, contact.email, contact.phone_e164?.replace(/\D/g, "") ?? null)));
  }],
  ["GET", /^\/v1\/contacts\/([^/]+)$/, ([id]) => {
    const contact = getRecords().contacts.find((item) => item.id === id);
    return contact ? json(withHistory(contact)) : problem(404, "Contact not found");
  }],
  ["PATCH", /^\/v1\/contacts\/([^/]+)$/, ([id], body) => {
    const contact = getRecords().contacts.find((item) => item.id === id);
    if (!contact) return problem(404, "Contact not found");
    if (currentUser()?.role === "admin") return problem(403, "Admin / IT accounts can view contacts but not change them");
    const details = DETAIL_KINDS.filter((kind) => body[kind] !== undefined && (body[kind] ?? null) !== detailOf(contact, kind));
    for (const kind of details) {
      const value = body[kind] as string | null;
      if (value && holderOf(kind, value, id))
        return problem(409, `This ${DETAIL_NAME[kind]} already belongs to another buyer in the CRM. If it really is this buyer's now, use 'these details now belong to a new buyer' with a short note.`);
    }
    for (const kind of details) {
      expire(contact, kind, String(body.note ?? "corrected by staff"), null);
      setDetail(contact, kind, (body[kind] as string | null) ?? null);
    }
    // the other fields as sent (the details and their note were handled above)
    Object.assign(contact, Object.fromEntries(Object.entries(body).filter(([key, value]) => value !== undefined && ![...DETAIL_KINDS, "note"].includes(key))));
    const deal = getState().deals.find((item) => item.contact.id === id);
    if (deal) Object.assign(deal.contact, { full_name: contact.full_name, preferred_channel: contact.preferred_channel, language: contact.language, timezone: contact.timezone, company_id: contact.company_id });
    return json(withHistory(contact));
  }],
  // #216 / #297: "these details now belong to this buyer": taken off the buyer who had them (kept there as expired)
  ["POST", /^\/v1\/contacts\/([^/]+)\/claim-details$/, ([id], body) => {
    const contact = getRecords().contacts.find((item) => item.id === id);
    if (!contact) return problem(404, "Contact not found");
    const note = String(body.note ?? "").trim();
    if (note.length < 3 || note.length > 500) return problem(422, "Add a short note (3 to 500 characters): why these details are this buyer's now");
    const moving = DETAIL_KINDS.filter((kind) => typeof body[kind] === "string" && body[kind]);
    if (!moving.length) return problem(422, "Give at least one phone, email or Telegram id");
    for (const kind of moving) {
      const value = String(body[kind]);
      const holder = holderOf(kind, value, id);
      if (holder) {
        expire(holder, kind, note, id);
        setDetail(holder, kind, null);
      }
      expire(contact, kind, note, null);
      setDetail(contact, kind, value);
    }
    return json(withHistory(contact));
  }],
  ["GET", /^\/v1\/companies$/, (_, __, query) => page(getRecords().companies.filter((company) => matches(query.get("q"), company.name)))],
  ["GET", /^\/v1\/companies\/([^/]+)$/, ([id]) => {
    const company = getRecords().companies.find((item) => item.id === id);
    return company ? json(company) : problem(404, "Company not found");
  }],
  ["POST", /^\/v1\/companies$/, (_, body) => {
    const company = { id: newId(), name: String(body.name), country_code: null, city: null, customer_type: null, vat_trn: null, website: null, notes: null, ...body, created_at: nowIso() } as Schemas["CompanyRow"];
    getRecords().companies.unshift(company);
    return json(company, 201);
  }],
  ["PATCH", /^\/v1\/companies\/([^/]+)$/, ([id], body) => {
    const company = getRecords().companies.find((item) => item.id === id);
    if (!company) return problem(404, "Company not found");
    const [before, after] = diff(company, body);
    Object.assign(company, body);
    logChange("company_updated", "company", id, before, after);
    return json(company);
  }],

  // ---------- Catalogue and price list (§20.7) ----------
  ["GET", /^\/v1\/products$/, (_, __, query) => {
    const category = query.get("category");
    const quotable = query.get("quotable");
    return json(getRecords().products.filter((product) => (!category || product.category_code === category) && (quotable === null || String(product.is_quotable) === quotable)));
  }],
  // #126: for-sale, active items with no current price or switched off for quoting (custom printing is priced by hand).
  ["GET", /^\/v1\/products\/unpriced$/, () => {
    const { products, tiers } = getRecords();
    const priced = new Set(tiers.filter((tier) => tier.status !== "superseded").map((tier) => tier.product_id));
    return json(products.filter((product) => product.is_active && (!priced.has(product.id) || !product.is_quotable)).map((product) => ({ id: product.id, sku: product.sku, name: product.name, brand: "Arifaa", why: priced.has(product.id) ? "not_quotable" : "no_price_tiers" })));
  }],
  ["GET", /^\/v1\/products\/([^/]+)$/, ([id]) => {
    const product = getRecords().products.find((item) => item.id === id);
    if (!product) return problem(404, "Product not found");
    // 2.9 (#288): the ERP packing items that name the product's model (outer carton, lid).
    const model = product.name.split(" ")[0].toUpperCase();
    const packing_items = [
      { sku: `${product.sku}-CTN`, description: `OUTER CTN ${model} ${product.name.toUpperCase()}`, brand: "Arifa", packing: "1*1 PCS", category: "PACKING MATERIAL" },
      { sku: `${product.sku}-LID`, description: `${model} LID`, brand: "Arifa", packing: "1*500 PCS", category: "PACKING MATERIAL" },
    ];
    return json({ ...product, packing_items });
  }],
  ["PATCH", /^\/v1\/products\/([^/]+)$/, ([id], body) => {
    const product = getRecords().products.find((item) => item.id === id);
    if (!product) return problem(404, "Product not found");
    const patch = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== null && value !== undefined));
    const [before, after] = diff(product, patch);
    Object.assign(product, patch);
    logChange("product.updated", "product", id, before, after);
    return json(product);
  }],
  // CRM-14: the current and scheduled tiers; history=true adds the superseded ones.
  ["GET", /^\/v1\/products\/([^/]+)\/price-tiers$/, ([id], _, query) => {
    const withHistory = query.get("history") === "true";
    return json(getRecords().tiers.filter((tier) => tier.product_id === id && (withHistory || tier.status !== "superseded")).sort((a, b) => Number(a.min_qty) - Number(b.min_qty) || a.valid_from.localeCompare(b.valid_from)));
  }],
  ["POST", /^\/v1\/products\/([^/]+)\/price-tiers$/, ([id], body) => {
    const tier = { id: newId(), product_id: id, min_qty: String(body.min_qty), max_qty: body.max_qty ? String(body.max_qty) : null, list_price: Number(body.list_price).toFixed(2), min_price: body.min_price ? Number(body.min_price).toFixed(2) : null, currency: "INR", valid_from: typeof body.valid_from === "string" ? body.valid_from : nowIso() };
    const tierWithStatus = { ...tier, status: tier.valid_from > nowIso() ? ("scheduled" as const) : ("current" as const) };
    // CRM-14: the first price makes the item quotable.
    const isFirstPrice = !getRecords().tiers.some((item) => item.product_id === id && item.status !== "superseded");
    const product = getRecords().products.find((item) => item.id === id);
    if (product && isFirstPrice) product.is_quotable = true;
    getRecords().tiers.push(tierWithStatus);
    // Like the backend's log: the product, the quantities, the prices and the start date.
    logChange("price_tier.created", "price_tier", tier.id, null, { product_id: tier.product_id, source: "manual", min_qty: tier.min_qty, max_qty: tier.max_qty, list_price: tier.list_price, min_price: tier.min_price, valid_from: nowIso() });
    return json(tierWithStatus, 201);
  }],
  ["PATCH", /^\/v1\/price-tiers\/([^/]+)$/, withTier((tier, body) => {
    const patch: Body = {};
    for (const key of ["min_qty", "max_qty", "list_price", "min_price"]) {
      if (body[key] !== undefined) patch[key] = body[key] === null ? null : key.endsWith("price") ? Number(body[key]).toFixed(2) : String(body[key]);
    }
    const [before, after] = diff(tier, patch);
    Object.assign(tier, patch);
    logChange("price_tier.updated", "price_tier", tier.id, before, after);
    return json(tier);
  })],
  ["DELETE", /^\/v1\/price-tiers\/([^/]+)$/, withTier((tier) => {
    getRecords().tiers = getRecords().tiers.filter((item) => item.id !== tier.id);
    logChange("price_tier.deleted", "price_tier", tier.id, { product_id: tier.product_id, min_qty: tier.min_qty, max_qty: tier.max_qty, list_price: tier.list_price, min_price: tier.min_price }, null);
    return new Response(null, { status: 204 });
  })],
  ["GET", /^\/v1\/products\/([^/]+)\/history$/, ([id]) => {
    const tierIds = new Set(getRecords().tiers.filter((tier) => tier.product_id === id).map((tier) => tier.id));
    return json(getRecords().changes.filter((change) => change.entity_id === id || tierIds.has(change.entity_id)));
  }],
  ["GET", /^\/v1\/price-list\/history$/, () => json(getRecords().changes.filter((change) => ["price_tier", "price_list", "catalogue"].includes(change.entity_type)))],
  ["GET", /^\/v1\/price-list\/export$/, () => csv("price-list", tierRows())],
  ["POST", /^\/v1\/price-list\/import$/, (_, __, query) =>
    json({ saved: 0, dry_run: query.get("dry_run") === "true", needs_confirm: false, big_change_pct: "30", tiers: [], expiring_quotes: [], errors: [{ row: 0, field: "file", error: "Sample data can't read Excel files. This works once the backend is connected." }] })],

  // ---------- Stock (§20.8) ----------
  ["GET", /^\/v1\/stock$/, () => json(getRecords().stock)],
  ["PUT", /^\/v1\/stock$/, (_, body) => {
    const item = getRecords().stock.find((row) => (body.product_id && row.product_id === body.product_id) || (body.material_code && row.material_code === body.material_code));
    if (!item) return problem(404, "Stock item not found");
    logChange("stock_set", "stock", item.id, { quantity: item.quantity }, { quantity: String(body.quantity) });
    item.quantity = String(body.quantity);
    return json(item);
  }],

  // ---------- Exports (§20.12) ----------
  ["GET", /^\/v1\/exports\/([^/]+)$/, ([entity]) => csv(entity, exportRows(entity))],
];

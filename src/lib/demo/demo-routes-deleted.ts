/**
 * The sample backend's soft deletes (4 Dec, Bug_Fix_1 §1.4): a deleted record leaves its list and is kept here with
 * who, when and why, so the Deleted items page can list it, show its history and restore it.
 */
import type { Schemas } from "@/lib/api/client";
import { getRecords } from "./demo-records";
import { type Body, currentUser, getState, json, nowIso, problem, words } from "./demo-store";
import type { Handler } from "./demo-routes";

type Kind = Schemas["DeletedOut"]["kind"];
type Deleted = Schemas["DeletedOut"] & { restore: () => void; record: Record<string, unknown> };

const deleted: Deleted[] = [];
const history = new Map<string, Schemas["HistoryOut"][]>();
const keyOf = (kind: string, id: string) => `${kind}:${id}`;
const textOf = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

function addHistory(kind: string, id: string, action: string, reason: string | null) {
  const entries = history.get(keyOf(kind, id)) ?? [];
  const actor = currentUser()?.full_name ?? "system";
  entries.unshift({ action, at: nowIso(), actor, actor_name: actor, before: null, after: reason ? { reason } : null });
  history.set(keyOf(kind, id), entries);
}

/** Keeps a deleted record (a copy of every field, and how to put it back) and answers like the backend. */
export function recordDeletion(kind: Kind, id: string, label: string, body: Body, restore: () => void, record: object = {}) {
  const me = currentUser();
  const reason = textOf(body.reason);
  deleted.unshift({ kind, id, label, deleted_at: nowIso(), deleted_by: me?.id ?? null, deleted_by_name: me?.full_name ?? null, reason, how: "screen", restore, record: { ...record } });
  addHistory(kind, id, "deleted", reason);
  return json({ kind, id, deleted: true });
}

/** Takes an item out of a list and returns how to put it back where it was. */
function takeOut<T extends { id: string }>(list: T[], id: string): (() => void) | null {
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const [item] = list.splice(index, 1);
  return () => list.splice(Math.min(index, list.length), 0, item);
}

const notFound = () => problem(404, "Not found");

export const DELETED_ROUTES: [string, RegExp, Handler][] = [
  ["DELETE", /^\/v1\/deals\/([^/]+)$/, ([id], body) => {
    const deal = getState().deals.find((item) => item.id === id);
    if (!deal) return notFound();
    if (deal.stage === "WON") return problem(409, "This deal has an order or a payment: cancel the order instead", { reason: "has_order" });
    const restore = takeOut(getState().deals, id)!;
    return recordDeletion("deal", id, `Deal ${deal.number}`, body, restore, deal);
  }],
  ["DELETE", /^\/v1\/contacts\/([^/]+)$/, ([id], body) => {
    const contact = getRecords().contacts.find((item) => item.id === id);
    if (!contact) return notFound();
    if (getState().deals.some((deal) => deal.contact.id === id && !["WON", "LOST"].includes(deal.stage))) return problem(409, "This contact has open deals: delete or close them first", { reason: "has_deals" });
    return recordDeletion("contact", id, `Contact ${contact.full_name ?? contact.email ?? ""}`.trim(), body, takeOut(getRecords().contacts, id)!, contact);
  }],
  ["DELETE", /^\/v1\/companies\/([^/]+)$/, ([id], body) => {
    const company = getRecords().companies.find((item) => item.id === id);
    return company ? recordDeletion("company", id, `Company ${company.name}`, body, takeOut(getRecords().companies, id)!, company) : notFound();
  }],
  ["DELETE", /^\/v1\/products\/([^/]+)$/, ([id], body) => {
    const product = getRecords().products.find((item) => item.id === id);
    if (!product) return notFound();
    // A deleted product is switched off for quoting; restoring it switches it on again.
    const putBack = takeOut(getRecords().products, id)!;
    product.is_quotable = false;
    return recordDeletion("product", id, `Product ${product.name}`, body, () => (putBack(), (product.is_quotable = true)), product);
  }],
  ["DELETE", /^\/v1\/users\/([^/]+)$/, ([id], body) => {
    const member = getRecords().staff.find((item) => item.id === id);
    if (!member) return notFound();
    if (member.role === "md") return problem(422, "The MD's account can't be deleted", { reason: "md_protected" });
    if (member.id === currentUser()?.id) return problem(403, "You can't delete your own account");
    return recordDeletion("user", id, `User ${member.full_name}`, body, takeOut(getRecords().staff, id)!, member);
  }],
  ["DELETE", /^\/v1\/tasks\/([^/]+)$/, ([id], body) => {
    const task = getState().tasks.find((item) => item.id === id);
    if (!task) return notFound();
    // The task leaves the inbox; restoring puts it back as it was.
    const status = task.status;
    task.status = "cancelled";
    return recordDeletion("task", id, `Task ${words(task.kind).toLowerCase()}`, body, () => (task.status = status), task);
  }],

  ["GET", /^\/v1\/deleted$/, (_, __, query) => {
    const kind = query.get("kind");
    // The list answers without the sample's own "how to restore" helper.
    return json(deleted.filter((item) => !kind || item.kind === kind).map((item) => ({ ...item, restore: undefined, record: undefined })));
  }],
  // #317: the record in full and its history, oldest first
  ["GET", /^\/v1\/deleted\/([^/]+)\/([^/]+)$/, ([kind, id]) => {
    const item = deleted.find((entry) => entry.kind === kind && entry.id === id);
    if (!item) return problem(404, "Not in the deleted items");
    return json({ ...item, restore: undefined, record: undefined, details: item.record, history: [...(history.get(keyOf(kind, id)) ?? [])].reverse() });
  }],
  ["GET", /^\/v1\/deleted\/([^/]+)\/([^/]+)\/history$/, ([kind, id]) => json(history.get(keyOf(kind, id)) ?? [])],
  ["POST", /^\/v1\/deleted\/([^/]+)\/([^/]+)\/restore$/, ([kind, id]) => {
    const index = deleted.findIndex((item) => item.kind === kind && item.id === id);
    if (index === -1) return problem(404, "Not in the deleted items");
    const [item] = deleted.splice(index, 1);
    item.restore();
    addHistory(kind, id, "restored", null);
    return json({ kind, id, deleted: false });
  }],
];

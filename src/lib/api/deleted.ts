"use client";

/**
 * 4 Dec (Bug_Fix_1 §1.4): every delete is soft. A deleted item leaves every list and the AI; the manager or the MD
 * sees it on the Deleted items page, with its history, and can restore it (MFA).
 */
import { api, unwrap, type Schemas } from "./client";
import { runAction } from "./crm";
import { useApi } from "./use-api";

export type DeletedItem = Schemas["DeletedOut"];
export type DeletedHistory = Schemas["HistoryOut"];
/** #317 (16 Dec): the deleted record in full (every field) and every change to it, oldest first. */
export type DeletedDetail = Schemas["DeletedDetailOut"];
export type DeletedKind = "deal" | "requirement" | "contact" | "company" | "product" | "task" | "user";

export const KIND_LABEL: Record<DeletedKind, string> = {
  deal: "Deal",
  requirement: "Product line",
  contact: "Contact",
  company: "Company",
  product: "Product",
  task: "Task",
  user: "User",
};

const DELETED = "deleted";
/** What reloads after a delete or a restore of each kind (the lists that show it). */
const LISTS: Record<DeletedKind, string[]> = {
  deal: ["deal", "inbox", "orders"],
  requirement: ["deal"],
  contact: ["contacts", "deal"],
  company: ["companies", "contacts"],
  product: ["products"],
  task: ["inbox"],
  user: ["staff"],
};

/** The record's own delete endpoint; the optional reason goes in the body. */
async function deleteCall(kind: Exclude<DeletedKind, "requirement">, id: string, body: Schemas["DeleteIn"]) {
  switch (kind) {
    case "deal":
      return unwrap(await api.DELETE("/v1/deals/{deal_id}", { params: { path: { deal_id: id } }, body }));
    case "contact":
      return unwrap(await api.DELETE("/v1/contacts/{contact_id}", { params: { path: { contact_id: id } }, body }));
    case "company":
      return unwrap(await api.DELETE("/v1/companies/{company_id}", { params: { path: { company_id: id } }, body }));
    case "product":
      return unwrap(await api.DELETE("/v1/products/{product_id}", { params: { path: { product_id: id } }, body }));
    case "task":
      return unwrap(await api.DELETE("/v1/tasks/{task_id}", { params: { path: { task_id: id } }, body }));
    case "user":
      return unwrap(await api.DELETE("/v1/users/{user_id}", { params: { path: { user_id: id } }, body }));
  }
}

export function deleteRecord(kind: Exclude<DeletedKind, "requirement">, id: string, label: string, reason: string) {
  return runAction(() => deleteCall(kind, id, { reason: reason.trim() || null }), `${label} deleted: the manager or the MD can restore it`, [DELETED, ...LISTS[kind]]);
}

/** Manager / MD only (null skips the call); kind narrows the list. */
export const useDeletedItems = (kind: DeletedKind | null, canSee: boolean) =>
  useApi(canSee ? `${DELETED}:${kind ?? "all"}` : null, async () => unwrap(await api.GET("/v1/deleted", { params: { query: { kind: kind ?? undefined, limit: 200 } } })));

/** #317: the whole record and its history, loaded when its details open (manager / MD). */
export const useDeletedDetail = (item: DeletedItem | null) =>
  useApi(item ? `${DELETED}:detail:${item.kind}:${item.id}` : null, async () =>
    unwrap(await api.GET("/v1/deleted/{kind}/{row_id}", { params: { path: { kind: item!.kind, row_id: item!.id } } })),
  );

/** Every delete and restore of one item (the audit trail), loaded when its details open. */
export const useDeletedHistory = (item: DeletedItem | null) =>
  useApi(item ? `${DELETED}:history:${item.kind}:${item.id}` : null, async () =>
    unwrap(await api.GET("/v1/deleted/{kind}/{row_id}/history", { params: { path: { kind: item!.kind, row_id: item!.id } } })),
  );

/** MFA. A restored product or user is switched on again; a restored deal's AI is on, its follow-ups stay paused. */
export function restoreDeleted(item: DeletedItem) {
  const kind = item.kind as DeletedKind;
  return runAction(
    async () => unwrap(await api.POST("/v1/deleted/{kind}/{row_id}/restore", { params: { path: { kind: item.kind, row_id: item.id } } })),
    `${item.label} restored`,
    [DELETED, ...(LISTS[kind] ?? [])],
  );
}

"use client";

/**
 * WP-D12 the ERP items behind the catalogue (link, link warning, for-sale state, stock in the ERP unit; no cost),
 * the manager's for-sale switch (#80), and the ERP costs (#112: manager / MD with MFA).
 */
import { api, unwrap, type Schemas } from "./client";
import { runAction } from "./crm";
import { useApi } from "./use-api";

export type ErpItem = Schemas["ErpItemOut"];
export type ErpCosts = Schemas["ErpCostsOut"];
export type ErpCost = Schemas["ErpCostOut"];

/** The list filters the backend offers: all, for sale or not, no website link, or a link to confirm. */
export type ErpFilter = "all" | "for_sale" | "not_for_sale" | "unlinked" | "warnings";

const ERP_ITEMS = "erp:items";

const queryOf = (filter: ErpFilter) => ({
  for_sale: filter === "for_sale" ? true : filter === "not_for_sale" ? false : undefined,
  unlinked: filter === "unlinked" || undefined,
  warnings: filter === "warnings" || undefined,
});

/** false skips the call (manager, admin and MD only). */
export const useErpItems = (filter: ErpFilter, canList: boolean) =>
  useApi(canList ? `${ERP_ITEMS}:${filter}` : null, async () => unwrap(await api.GET("/v1/catalogue/erp-items", { params: { query: queryOf(filter) } })));

/** #80: on or off for sale, or null to go back to the import's rule. The switch survives later imports. */
export function setForSale(item: ErpItem, forSale: boolean | null) {
  return runAction(
    async () => unwrap(await api.PUT("/v1/catalogue/products/{sku}/for-sale", { params: { path: { sku: item.sku } }, body: { for_sale: forSale } })),
    forSale === null ? `${item.sku} follows the import rule again` : forSale ? `${item.sku} is for sale` : `${item.sku} is off sale: never quoted or shown to buyers`,
    [ERP_ITEMS, "products"],
  );
}

/** #112 (manager / MD with MFA): false skips the call, so an email-code session never asks. */
export const useErpCosts = (belowCostOnly: boolean, canSee: boolean) =>
  useApi(canSee ? `erp:costs:${belowCostOnly}` : null, async () => unwrap(await api.GET("/v1/catalogue/erp-costs", { params: { query: { below_cost_only: belowCostOnly } } })));

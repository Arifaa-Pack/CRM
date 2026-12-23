"use client";

/**
 * D64 (#100): after a price-list change, the sent quotations whose catalogue price is now different (manager / MD),
 * and the one click that re-prices them at today's prices and re-sends them (MFA; the click is the approval).
 */
import { api, unwrap, type Schemas } from "./client";
import { runAction } from "./crm";
import { useApi } from "./use-api";

export type OutdatedQuote = Schemas["OutdatedQuoteOut"];
export type RepriceResult = Schemas["RepriceOut"];

const OUTDATED = "quotes:outdated";

/** null skips the call (only the manager and the MD may list them). */
export const useOutdatedQuotes = (canList: boolean) => useApi(canList ? OUTDATED : null, async () => unwrap(await api.GET("/v1/quotes/outdated")));

/** No ids: every quote on the list. A quote that can't be re-priced comes back in `skipped` with the reason. */
export function repriceQuotes(dealIds: string[] | null) {
  return runAction(
    async () => unwrap(await api.POST("/v1/quotes/outdated/reprice", { body: { deal_ids: dealIds } })),
    "Re-priced at today's prices",
    // The re-sent quotes change their deals, approvals and the inbox too.
    [OUTDATED, "deal", "approvals", "inbox"],
  );
}

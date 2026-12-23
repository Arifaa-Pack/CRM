"use client";

/** The deal page's day-to-day work (§11, §14, §15): quotes, talking to the buyer, stops, takeover, orders. */
import { ApiError, api, unwrap, type Schemas } from "./client";
import { type Deal, afterDealChange, dealPath, runAction } from "./crm";
import { revalidate, useApi } from "./use-api";
import { showToast } from "@/components/Toaster";

export type QuoteEdits = Schemas["QuoteEditsIn"];
export type ManualQuote = Schemas["ManualQuoteIn"];
export type Order = Schemas["OrderRow"];
export type OrderStatus = Schemas["OrderStatusIn"]["status"];
export type OptOut = Schemas["OptOutIn"];
export type MessageChannel = NonNullable<Schemas["StaffMessageIn"]["channel"]>;

export const INCOTERMS = ["EXW", "FCA", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DDP"] as const;

/** A fresh key per send, so a double tap reaches the buyer once (CRM_API.md §2). */
const newClientKey = () => crypto.randomUUID();
const afterQuoteChange = (dealId: string) => [...afterDealChange(dealId), "approvals"];

export const useQuoteVersion = (id: string | null) => useApi(id ? `quote:${id}` : null, async () => unwrap(await api.GET("/v1/quote-versions/{version_id}", { params: { path: { version_id: id! } } })));

/** §11.3 "Edit then approve": only the changed fields; below the minimum goes to the manager first. */
export function reviseQuote(dealId: string, edits: QuoteEdits) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/quotes/revise", { ...dealPath(dealId), body: edits })), "Revised quote sent for approval", afterQuoteChange(dealId));
}

/** Versions the buyer received: they have a PDF, and a final quote can follow them. */
export const isSentQuote = (version: { status: string }) => version.status === "sent" || version.status === "accepted";

/**
 * #138 (CRM-09), the worst case only: the buyer agreed where the AI could not make the final quote. It is built at the
 * sent quote's offer and goes to Approval 2 like the AI's; asking twice returns the same waiting version.
 */
export function makeFinalQuote(dealId: string, note: string) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/final-quote", { ...dealPath(dealId), body: { note: note || null } })), "Final quote made: waiting for Approval 2", afterQuoteChange(dealId));
}

/** CRM-16: the exact PDF the buyer received for a version, opened in a new tab (fetched with the staff sign-in). */
export async function openQuotePdf(versionId: string) {
  // The tab is opened at once: a tab opened after waiting for the file is blocked by the browser.
  const tab = window.open("", "_blank");
  try {
    const result = await api.GET("/v1/quote-versions/{version_id}/pdf", { params: { path: { version_id: versionId } }, parseAs: "stream" });
    unwrap(result);
    const url = URL.createObjectURL(await result.response.blob());
    if (tab) tab.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    showToast(error instanceof ApiError ? error.message : "The PDF couldn't be opened");
  }
}

/** Team review (18 Dec, item 70): the quote PDF saved to the computer, ready to print or send. */
export async function downloadQuotePdf(versionId: string, fileName: string) {
  try {
    const result = await api.GET("/v1/quote-versions/{version_id}/pdf", { params: { path: { version_id: versionId } }, parseAs: "stream" });
    unwrap(result);
    const url = URL.createObjectURL(await result.response.blob());
    const link = Object.assign(document.createElement("a"), { href: url, download: `${fileName}.pdf` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    showToast(error instanceof ApiError ? error.message : "The PDF couldn't be downloaded");
  }
}

/** D8: a custom or unpriced item priced by hand, then approved as usual. */
export function createManualQuote(dealId: string, quote: ManualQuote) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/quotes/manual", { ...dealPath(dealId), body: quote })), "Manual quote sent for approval", afterQuoteChange(dealId));
}

export type SendResult = "sent" | "window_closed" | "failed";

/**
 * §14: reply to the buyer on the same channel and company number. WhatsApp's 24-hour window may be closed:
 * the caller then offers the re-open message (`reopenTemplate`). Other refusals are toasted by runAction.
 */
export async function sendMessage(dealId: string, text: string, channel: MessageChannel | null, reopenTemplate = false): Promise<SendResult> {
  let windowClosed = false;
  const result = await runAction(
    async () => {
      try {
        return unwrap(await api.POST("/v1/deals/{deal_id}/messages", { ...dealPath(dealId), body: { text, channel, client_key: newClientKey(), reopen_template: reopenTemplate } }));
      } catch (error) {
        if (error instanceof ApiError && error.reason === "window_closed") windowClosed = true;
        throw error;
      }
    },
    reopenTemplate ? "Re-open message sent" : "Message sent",
    [`deal:${dealId}`],
  );
  return result ? "sent" : windowClosed ? "window_closed" : "failed";
}

/** §14 click-to-call: the salesperson's phone rings first, then the buyer's. */
export function callBuyer(dealId: string) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/call", { ...dealPath(dealId), body: { client_key: newClientKey() } })), "Calling: your phone rings first", [`deal:${dealId}`]);
}

/** §8.1 step 4: record a stop the buyer asked for. It can never be removed here. */
export function recordOptOut(dealId: string, optOut: OptOut) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/opt-out", { ...dealPath(dealId), body: optOut })), "Stop recorded: no more messages to this buyer", afterDealChange(dealId));
}

/** §12 below-minimum alert (manager / MD): an approved special price the AI may state; optionally hand back to the AI. */
export function setSpecialPrice(dealId: string, unitPrice: string, resumeAi: boolean) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/offer", { ...dealPath(dealId), body: { unit_price: unitPrice, resume_ai: resumeAi } })), "Special price approved", afterQuoteChange(dealId));
}

/** §14 practical notes: the salesperson shared a personal contact with the buyer. */
export function markPersonalContactShared(dealId: string) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/personal-contact-shared", dealPath(dealId))), "Noted on the deal", [`deal:${dealId}`]);
}

/** §3: the MD takes the deal over (the salesperson is read-only), or hands it back. */
export function setTakeover(deal: Deal, takeOver: boolean) {
  return runAction(
    async () => unwrap(await (takeOver ? api.POST("/v1/deals/{deal_id}/takeover", dealPath(deal.id)) : api.POST("/v1/deals/{deal_id}/handback", dealPath(deal.id)))),
    takeOver ? `You took over ${deal.number}` : `${deal.number} handed back`,
    afterDealChange(deal.id),
  );
}

/** The order of a won deal (the orders list is filtered here: the API has no per-deal order read). */
export const useDealOrder = (dealId: string, isWon: boolean) =>
  useApi(isWon ? `orders:${dealId}` : null, async () => unwrap(await api.GET("/v1/orders", { params: { query: { limit: 100 } } })).items.find((order) => order.deal_id === dealId) ?? null);

/** §15.3 order tracking: ready → shipped → delivered (or cancelled); `onDate` is the day it happened (empty = today). */
export function updateOrderStatus(order: Order, status: OrderStatus, trackingRef?: string, onDate?: string) {
  return runAction(
    async () => {
      const result = unwrap(await api.PATCH("/v1/deals/orders/{order_id}", { params: { path: { order_id: order.id } }, body: { status, on_date: onDate || null, tracking_ref: trackingRef || null } }));
      revalidate(`orders:${order.deal_id}`, "orders:list");
      return result;
    },
    `Order ${order.number}: ${status}`,
    [`deal:${order.deal_id}`],
  );
}

export type PaymentInput = Schemas["PaymentIn"];
/** §15.1 / D20: a payment received on a won deal (the balance after the advance); every detail is optional. Needs MFA. */
export function recordPayment(dealId: string, payment: PaymentInput) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/payments", { ...dealPath(dealId), body: payment })), "Payment recorded", afterDealChange(dealId));
}

export type LineCost = Schemas["LineCostOut"];
/** T3: how each quote line's price is built (material rate, yield, unit cost, markup): MD only, so loaded only for the MD. */
export const useQuoteCosts = (versionId: string | null) =>
  useApi(versionId ? `quote-costs:${versionId}` : null, async () => unwrap(await api.GET("/v1/quote-versions/{version_id}/costs", { params: { path: { version_id: versionId! } } })));

/** Every listed quote version with its lines, for "Compare all versions" (one GET per version). */
export const useQuoteVersions = (ids: string[]) =>
  useApi(ids.length ? `quote:all:${ids.join(",")}` : null, () =>
    Promise.all(ids.map(async (id) => unwrap(await api.GET("/v1/quote-versions/{version_id}", { params: { path: { version_id: id } } })))),
  );

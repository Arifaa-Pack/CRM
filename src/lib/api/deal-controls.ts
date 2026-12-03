"use client";

/**
 * The deal controls from the 1 Dec decisions (CRM_API.md): a deal entered by hand, the AI taken over or handed back
 * per channel, follow-ups paused or resumed, "keep refreshing this quote", a special price declined, and a buyer's
 * data deleted on their request.
 */
import { api, unwrap, type Schemas } from "./client";
import { type DealDetail, afterDealChange, dealPath, runAction } from "./crm";

export type ManualDeal = Schemas["ManualDealIn"];
export type BuyerChannel = NonNullable<Schemas["TakeoverIn"]["channels"]>[number];

export const CHANNEL_LABEL: Record<BuyerChannel, string> = { whatsapp: "WhatsApp", email: "Email", phone: "Phone", telegram: "Telegram" };

/** The channels this buyer can be reached on (the website chat is never taken over, so it is not listed). */
export function buyerChannels(deal: DealDetail): BuyerChannel[] {
  const { contact } = deal;
  const channels: [BuyerChannel, unknown][] = [
    ["whatsapp", contact.whatsapp_e164],
    ["email", contact.email],
    ["phone", contact.phone_e164],
    ["telegram", contact.telegram_chat_id],
  ];
  return channels.filter(([, reachable]) => Boolean(reachable)).map(([channel]) => channel);
}

/** #103: a product description and a phone or email are enough; the new deal opens straight away. */
export function createDeal(deal: ManualDeal) {
  return runAction(async () => unwrap(await api.POST("/v1/deals", { body: deal })), "Deal created", ["deals", "inbox"]);
}

/** D65: one channel (or all, with none given) is the person's; the AI stays quiet there only. */
export function takeOverChannels(deal: DealDetail, channels: BuyerChannel[] | null) {
  return runAction(
    async () => unwrap(await api.POST("/v1/deals/{deal_id}/channels/takeover", { ...dealPath(deal.id), body: { channels } })),
    channels?.length === 1 ? `You took over ${CHANNEL_LABEL[channels[0]]}` : "You took over every channel",
    afterDealChange(deal.id),
  );
}

/** The AI answers again on these channels (all, with none given). */
export function releaseChannels(deal: DealDetail, channels: BuyerChannel[] | null) {
  return runAction(
    async () => unwrap(await api.POST("/v1/deals/{deal_id}/channels/release", { ...dealPath(deal.id), body: { channels } })),
    channels?.length === 1 ? `${CHANNEL_LABEL[channels[0]]} handed back to the AI` : "Every channel handed back to the AI",
    afterDealChange(deal.id),
  );
}

/** D63: pausing cancels every queued follow-up; resuming starts a new day 2/5/10/17/24 sequence from now. */
export function setFollowupsPaused(deal: DealDetail, isPaused: boolean) {
  return runAction(
    async () => unwrap(await (isPaused ? api.POST("/v1/deals/{deal_id}/followups/pause", dealPath(deal.id)) : api.POST("/v1/deals/{deal_id}/followups/resume", dealPath(deal.id)))),
    isPaused ? "Follow-ups paused" : "Follow-ups resumed",
    afterDealChange(deal.id),
  );
}

/** D64 (manager / MD): on, every expiry with changed catalogue prices drafts a re-quote again; off, only once. */
export function setQuoteRefresh(deal: DealDetail, enabled: boolean) {
  return runAction(
    async () => unwrap(await api.PUT("/v1/deals/{deal_id}/quote-refresh", { ...dealPath(deal.id), body: { enabled } })),
    enabled ? "This quote will keep up with price changes" : "Quote refresh switched off",
    afterDealChange(deal.id),
  );
}

/** #101 (manager / MD, MFA): the salesperson gets a task to tell the buyer with this reason. */
export function declineSpecialPrice(deal: DealDetail, note: string) {
  return runAction(
    async () => {
      unwrap(await api.POST("/v1/deals/{deal_id}/offer/decline", { ...dealPath(deal.id), body: { note } }));
      return true;
    },
    "Special price declined: the salesperson will tell the buyer",
    afterDealChange(deal.id),
  );
}

/** #124 (manager / MD, MFA): every channel stops, then the buyer's details and messages are removed. */
export function eraseBuyer(deal: DealDetail, words: string) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/buyer/erase", { ...dealPath(deal.id), body: { words } })), "The buyer's data was deleted", afterDealChange(deal.id));
}

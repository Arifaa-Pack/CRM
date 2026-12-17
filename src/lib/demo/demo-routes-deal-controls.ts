/** The sample backend's answers for the 1 Dec deal controls (CRM_API.md): manual deals, channels, follow-ups, erase, outdated quotes. */
import { sampleNextStages } from "@/config/stages";
import { DEMO_STAFF, demoId } from "./demo-data";
import { type DealDetail, changeDeal, currentUser, dealById, getState, json, nowIso, problem } from "./demo-store";
import { type Handler, withDeal } from "./demo-routes";

type Channel = "whatsapp" | "email" | "phone" | "telegram";

const textOf = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const channelNames = (channels: Channel[]) => channels.map((channel) => channel.charAt(0).toUpperCase() + channel.slice(1)).join(", ");

/** The buyer's reachable channels, as the backend works them out from the contact. */
function reachable(deal: DealDetail): Channel[] {
  const { contact } = deal;
  const pairs: [Channel, unknown][] = [["whatsapp", contact.whatsapp_e164], ["email", contact.email], ["phone", contact.phone_e164], ["telegram", contact.telegram_chat_id]];
  return pairs.filter(([, value]) => Boolean(value)).map(([channel]) => channel);
}

/** POST /v1/deals: QUALIFIED at once; basic (priced by hand) unless a catalogue code was given. */
function createManualDeal(body: Record<string, unknown>) {
  const productText = textOf(body.product_text);
  const phone = textOf(body.phone);
  const email = textOf(body.email);
  if (!productText) return problem(422, "Describe the product");
  if (!phone && !email) return problem(422, "Give the buyer's phone or email");

  const { deals, quotes, timeline } = getState();
  const number = Math.max(...deals.map((deal) => Number(deal.number.replace(/\D/g, "")))) + 1;
  const me = currentUser();
  // A salesperson's deal is theirs; the manager's goes to the usual assignment (here: the first salesperson).
  const ownerId = me?.role === "sales" ? me.id : (DEMO_STAFF.find((member) => member.role === "sales")?.id ?? null);
  const id = demoId("deal", number);
  const now = nowIso();
  const deal: DealDetail = {
    id, number: `D-${number}`, stage: "QUALIFIED", ai_enabled: true, ai_paused_reason: null, currency: "INR", concessions_used: 0, next_action_at: null, owner_user_id: ownerId,
    taken_over_by: null, opted_out_at: null, version: 1, updated_at: now, quotation_in_progress: false, buyer_confirmed: false, buyer_identified: true,
    contact: {
      id: demoId("contact", number), full_name: textOf(body.name), phone_e164: phone, whatsapp_e164: phone, email, preferred_channel: phone ? "whatsapp" : "email", language: "en",
      timezone: "Asia/Kolkata", phone_status: "unknown", company_id: null, telegram_chat_id: null, confirmed: false,
    },
    requirements: [{
      id: `${id}-r`, product_id: textOf(body.product_sku), product_text: productText, spec: {}, quantity: body.quantity ? String(body.quantity) : null, unit: "pcs",
      delivery_country: textOf(body.delivery_country), delivery_city: textOf(body.delivery_city), needed_by: null,
    }],
    missing_fields: body.quantity ? [] : ["quantity"], lost_reason: null, lost_note: null, ai_summary: null, ai_summary_at: null, personal_contact_shared_at: null,
    next_stages: sampleNextStages("QUALIFIED"), followups_paused_at: null, auto_refresh_quote: false, taken_over_channels: [], open_request: null, qualification: textOf(body.product_sku) ? "full" : "basic",
  };
  deals.unshift(deal);
  quotes[id] = [];
  timeline[id] = [];
  changeDeal(deal, {}, `Entered by hand${textOf(body.company) ? ` for ${textOf(body.company)}` : ""}`);
  return json(deal, 201);
}

/** D64: two sent quotes whose catalogue price changed (one down, one up and negotiated, which can't be re-priced). */
const outdated = [
  { dealNumber: 1005, changed_lines: ["750ml Round Container: ₹7.90 → ₹7.60 per piece"], direction: "down" as const, negotiated: false },
  { dealNumber: 1045, changed_lines: ["750ml Round Container: ₹8.70 → ₹8.95 per piece"], direction: "up" as const, negotiated: true },
];

function outdatedQuotes() {
  return outdated.flatMap(({ dealNumber, ...rest }) => {
    const deal = dealById(demoId("deal", dealNumber));
    const version = deal && getState().quotes[deal.id][0];
    return deal && version ? [{ deal_id: deal.id, deal_number: deal.number, version_id: version.id, version_no: version.version_no, ...rest }] : [];
  });
}

/** POST /v1/quotes/outdated/reprice: a price that would rise is never re-sent by itself (the salesperson handles it). */
function reprice(body: Record<string, unknown>) {
  const wanted = (body.deal_ids as string[] | null) ?? outdatedQuotes().map((quote) => quote.deal_id);
  const repriced: string[] = [];
  const skipped: Record<string, string> = {};
  for (const quote of outdatedQuotes().filter((item) => wanted.includes(item.deal_id))) {
    if (quote.direction !== "down") {
      skipped[quote.deal_id] = "the price would rise, so the salesperson handles it";
      continue;
    }
    changeDeal(dealById(quote.deal_id)!, {}, "Re-priced the quote at today's prices and sent it to the buyer");
    repriced.push(quote.deal_id);
    outdated.splice(outdated.findIndex((item) => demoId("deal", item.dealNumber) === quote.deal_id), 1);
  }
  return json({ repriced, skipped });
}

export const DEAL_CONTROL_ROUTES: [string, RegExp, Handler][] = [
  ["POST", /^\/v1\/deals$/, (_, body) => createManualDeal(body)],
  ["GET", /^\/v1\/quotes\/outdated$/, () => json(outdatedQuotes())],
  ["POST", /^\/v1\/quotes\/outdated\/reprice$/, (_, body) => reprice(body)],
  ["POST", /^\/v1\/deals\/([^/]+)\/channels\/takeover$/, withDeal((deal, body) => {
    const channels = (body.channels as Channel[] | null) ?? reachable(deal);
    const taken = [...new Set([...(deal.taken_over_channels ?? []), ...channels])];
    changeDeal(deal, { taken_over_channels: taken }, `Took over ${channelNames(channels)} from the AI`);
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/channels\/release$/, withDeal((deal, body) => {
    const channels = (body.channels as Channel[] | null) ?? reachable(deal);
    const stillTaken = (deal.taken_over_channels ?? []).filter((channel) => !channels.includes(channel as Channel));
    // Once no channel is a person's any more, the AI is on again (as after "Hand back all channels").
    const aiBack = stillTaken.length === 0 && deal.ai_paused_reason === "human_takeover" ? { ai_enabled: true, ai_paused_reason: null } : {};
    changeDeal(deal, { taken_over_channels: stillTaken, ...aiBack }, `Handed ${channelNames(channels)} back to the AI`);
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/followups\/pause$/, withDeal((deal) => {
    if (!deal.followups_paused_at) changeDeal(deal, { followups_paused_at: nowIso() }, "Paused the follow-ups");
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/followups\/resume$/, withDeal((deal) => {
    changeDeal(deal, { followups_paused_at: null }, "Resumed the follow-ups (days 2, 5, 10, 17 and 24 from now)");
    return json(deal);
  })],
  ["PUT", /^\/v1\/deals\/([^/]+)\/quote-refresh$/, withDeal((deal, body) => {
    const enabled = Boolean(body.enabled);
    changeDeal(deal, { auto_refresh_quote: enabled }, enabled ? "Switched on: keep refreshing this quote" : "Switched off: keep refreshing this quote");
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/offer\/decline$/, withDeal((deal, body) => {
    if (!textOf(body.note)) return problem(422, "Give the reason the salesperson will tell the buyer");
    changeDeal(deal, { open_request: null }, `Declined the special price: ${textOf(body.note)}`);
    return new Response(null, { status: 204 });
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/buyer\/erase$/, withDeal((deal, body) => {
    if (!textOf(body.words)) return problem(422, "Paste the buyer's request");
    const contact = { ...deal.contact, full_name: null, phone_e164: null, whatsapp_e164: null, email: null, whatsapp_profile_name: null, telegram_chat_id: null };
    changeDeal(deal, { contact, opted_out_at: nowIso(), ai_enabled: false, ai_paused_reason: "opt_out", next_action_at: null, taken_over_channels: [] }, "Deleted the buyer's data on their request");
    return json(deal);
  })],
];

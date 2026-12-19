"use client";

/** The CRM's reads (as hooks) and changes (as actions that toast the result and reload what changed). */
import { stageLabel, type LostReason } from "@/config/stages";
import { showToast } from "@/components/Toaster";
import { ApiError, api, unwrap, type DealStage, type Schemas } from "./client";
import type { paths } from "./schema";
import { revalidate, useApi } from "./use-api";

export type Deal = Schemas["DealSummary"];
/** #180: one card of the board by buyer: the buyer and their deals (one per product). */
export type BuyerCard = Schemas["BuyerCard"];
export type DealDetail = Schemas["DealDetail"];
export type QuoteVersion = Schemas["QuoteVersionOut"];
export type InboxItem = Schemas["InboxItemOut"];
export type TimelineEvent = Schemas["TimelineOut"];
export type StaffMember = Schemas["UserAdminOut"];
export type Approval = Schemas["ApprovalOut"];
export type QuoteDecision = Schemas["DecisionIn"]["decision"];

/** The guide asks to poll the inbox and the open deal while visible (there is no push in v1). */
const POLL_MS = 30_000;
const PAGE_SIZE = 100;
const MAX_DEAL_PAGES = 10;

const DEALS = "deals";
const INBOX = "inbox";
const dealKey = (id: string) => `deal:${id}`;

/** The deals board's server filters (§20.3, §7A.3): stage, owner, country, product, SKU, value range, opted out, unassigned, escalated. */
export type DealFilters = Omit<NonNullable<paths["/v1/deals"]["get"]["parameters"]["query"]>, "cursor" | "limit" | "authorization">;

async function loadAllDeals(filters: DealFilters = {}): Promise<Deal[]> {
  const deals: Deal[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_DEAL_PAGES; page++) {
    const result = unwrap(await api.GET("/v1/deals", { params: { query: { ...filters, limit: PAGE_SIZE, cursor } } }));
    deals.push(...result.items);
    if (!result.next_cursor) break;
    cursor = result.next_cursor;
  }
  return deals;
}

/** #180 (16 Dec): the board by buyer, every page (`limit` counts cards, newest activity first). */
async function loadAllBuyers(filters: DealFilters = {}): Promise<BuyerCard[]> {
  const cards: BuyerCard[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_DEAL_PAGES; page++) {
    const result = unwrap(await api.GET("/v1/deals/buyers", { params: { query: { ...filters, limit: PAGE_SIZE, cursor } } }));
    cards.push(...result.items);
    if (!result.next_cursor) break;
    cursor = result.next_cursor;
  }
  return cards;
}

export const dealPath = (id: string) => ({ params: { path: { deal_id: id } } });

export const useDeals = () => useApi(DEALS, () => loadAllDeals());

/** The board with server filters; without any it is the same list as useDeals. */
export function useFilteredDeals(filters: DealFilters) {
  const active = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== null && value !== "")) as DealFilters;
  const key = Object.keys(active).length ? `${DEALS}:filtered:${JSON.stringify(active)}` : DEALS;
  return useApi(key, () => loadAllDeals(active));
}

/** The board by buyer with the same server filters as the deals board; null skips it (another view is open). */
export function useBuyers(filters: DealFilters | null) {
  const active = filters ? (Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== null && value !== "")) as DealFilters) : null;
  // under "deals", so a deal change (revalidate("deals")) reloads the cards too
  return useApi(active ? `${DEALS}:buyers:${JSON.stringify(active)}` : null, () => loadAllBuyers(active ?? {}));
}

export const useDeal = (id: string) => useApi(dealKey(id), async () => unwrap(await api.GET("/v1/deals/{deal_id}", dealPath(id))), POLL_MS);

/** One page of the timeline, newest first, and the cursor of the older page (null at the start of the deal). */
export const fetchTimelinePage = async (id: string, cursor?: string) => unwrap(await api.GET("/v1/deals/{deal_id}/timeline", { params: { path: { deal_id: id }, query: { cursor } } }));

/** The newest page, polled; older pages are loaded on request (team review, 18 Dec, item 67). */
export const useTimeline = (id: string) => useApi(`${dealKey(id)}:timeline`, () => fetchTimelinePage(id), POLL_MS);

/**
 * BE-29 (19 Dec): an internal note on the deal for the team (who wrote it and when). It goes to the deal's activity as a
 * grey system line; it is never sent to the buyer and the AI never reads it.
 */
export const addDealNote = (id: string, text: string) =>
  runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/notes", { ...dealPath(id), body: { text } })), "Note added", [`${dealKey(id)}:timeline`]);

/**
 * When the deal started: the time of its oldest timeline entry. The API sends no created date; the team counts this
 * as it (18 Dec). The timeline comes newest first, so its pages are followed to the last. Loaded once, never polled.
 */
export const useDealStartedAt = (id: string) =>
  useApi(`${dealKey(id)}:started`, async () => {
    let cursor: string | undefined;
    let oldest: string | null = null;
    do {
      const page = unwrap(await api.GET("/v1/deals/{deal_id}/timeline", { params: { path: { deal_id: id }, query: { limit: 100, cursor } } }));
      oldest = page.items.at(-1)?.at ?? oldest;
      cursor = page.next_cursor ?? undefined;
    } while (cursor);
    return oldest;
  });

export const useQuotes = (id: string) => useApi(`${dealKey(id)}:quotes`, async () => unwrap(await api.GET("/v1/deals/{deal_id}/quotes", dealPath(id))));

/** Bug 15: buyer messages are not shown in the CRM inbox (both spellings, as the backend's name is not in the API document). */
const HIDDEN_INBOX_KINDS = new Set(["buyer_message", "buyer_messages"]);

/**
 * Bug 16: once a deal's order is delivered its flow is complete, so its inbox items move from the Inbox to Order history.
 * Frontend only: the backend still keeps them open. If the orders cannot be loaded, nothing is moved.
 */
async function loadInbox(): Promise<{ open: InboxItem[]; moved: InboxItem[] }> {
  const [inboxResult, deliveredResult] = await Promise.all([api.GET("/v1/inbox"), api.GET("/v1/orders", { params: { query: { status: "delivered", limit: PAGE_SIZE } } })]);
  const items = unwrap(inboxResult).filter((item) => !HIDDEN_INBOX_KINDS.has(item.kind));
  const deliveredDeals = new Set(deliveredResult.data?.items.map((order) => order.deal_id) ?? []);
  return { open: items.filter((item) => !deliveredDeals.has(item.deal_id)), moved: items.filter((item) => deliveredDeals.has(item.deal_id)) };
}

export const useInbox = () => useApi(INBOX, async () => (await loadInbox()).open, POLL_MS);
/** The inbox items of delivered orders, shown on the Order history page. */
export const useMovedInbox = () => useApi(`${INBOX}:moved`, async () => (await loadInbox()).moved);

/** Staff names for owners and reassigning. Only manager, MD and admin may list them (null skips the call). */
export const useStaff = (canList: boolean) => useApi(canList ? "staff" : null, async () => unwrap(await api.GET("/v1/users")));

/**
 * The customer accepted this quote version. The API document lists no quote statuses; "accepted" is the sample
 * data's word, to be confirmed with the backend.
 */
export const isAcceptedQuote = (quote: QuoteVersion | undefined) => quote?.status === "accepted";

/** For a move from the pipeline board (its cards carry no quote): whether the deal's newest quote is accepted. */
export async function hasAcceptedQuote(dealId: string): Promise<boolean> {
  try {
    return isAcceptedQuote(unwrap(await api.GET("/v1/deals/{deal_id}/quotes", dealPath(dealId)))[0]);
  } catch {
    return false;
  }
}

export const useOpenApprovals = (canList: boolean) =>
  useApi(canList ? "approvals" : null, async () => unwrap(await api.GET("/v1/approvals", { params: { query: { status: "open", limit: PAGE_SIZE } } })).items, POLL_MS);

/**
 * The open approval of a quote version: from the approvals list, or else the person's inbox (with the approval id
 * as `ref_id`). 18 Dec: the CRM no longer limits who decides by role; the backend does.
 */
export function findOpenApproval(
  version: QuoteVersion,
  dealId: string,
  approvals: Approval[] | undefined,
  inbox: InboxItem[] | undefined,
): { id: string; dueAt: string | null } | null {
  const approval = approvals?.find((item) => item.quote_version_id === version.id);
  if (approval) return { id: approval.id, dueAt: approval.deadline_at };
  const inboxItem = inbox?.find((item) => item.deal_id === dealId && item.kind.includes("approval"));
  return inboxItem ? { id: inboxItem.ref_id, dueAt: inboxItem.due_at } : null;
}

/** CRM-11: a 403 for an email-code sign-in says what to do, not the backend's wording. */
const MFA_NEEDED = "This sign-in can't do this: sign in again (the authenticator app or the emailed code)";
const errorText = (error: ApiError) => (error.status === 403 && /multi-factor|mfa/i.test(error.message) ? MFA_NEEDED : error.message);

/**
 * Runs a change, toasts the outcome and reloads the affected reads. A 409 (changed by someone else) reloads too.
 * `onError` also gets a refusal, for a screen that marks what it names (e.g. #212's tier_overlap and its tier).
 */
export async function runAction<T>(call: () => Promise<T>, success: string, refresh: string[], onError?: (error: ApiError) => void): Promise<T | undefined> {
  try {
    const result = await call();
    showToast(success);
    revalidate(...refresh);
    return result;
  } catch (error) {
    showToast(error instanceof ApiError ? errorText(error) : "Something went wrong");
    if (error instanceof ApiError && error.status === 409) revalidate(...refresh);
    if (error instanceof ApiError) onError?.(error);
    return undefined;
  }
}

export const afterDealChange = (id: string) => [DEALS, dealKey(id), INBOX];

export interface MoveDetails {
  lost?: { reason: LostReason; note: string };
  /** §15 (#321): WON carries the optional advance (`advance`); there is no PAYMENT stage since 16 Dec. */
  won?: Schemas["WonIn"];
  /** Optional note on a stage move (StageMoveIn.reason). */
  reason?: string;
}

/** WON has its own step in the API (§15), with the advance in the same call; every other move goes through /stage. */
export function moveDeal(deal: Deal, to: DealStage, details?: MoveDetails) {
  return runAction(
    async () => {
      if (to === "WON") return unwrap(await api.POST("/v1/deals/{deal_id}/won", { ...dealPath(deal.id), body: details?.won ?? {} }));
      const lost = details?.lost;
      const body = { to, expected_version: deal.version, reason: details?.reason?.trim() || null, lost_reason: lost?.reason, lost_note: lost?.note || null };
      return unwrap(await api.POST("/v1/deals/{deal_id}/stage", { ...dealPath(deal.id), body }));
    },
    `${deal.number} moved to ${stageLabel(to)}`,
    afterDealChange(deal.id),
  );
}

export function reopenDeal(deal: Deal, reason: string) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/reopen", { ...dealPath(deal.id), body: { reason } })), `${deal.number} reopened`, afterDealChange(deal.id));
}

export type AiPauseReason = Schemas["AiToggleIn"]["reason"];

/** Pause the AI (with why: a person takes over, or an exception) or hand the chat back. */
export function setAiEnabled(deal: Deal, enabled: boolean, reason: AiPauseReason = "human_takeover") {
  return runAction(
    async () => unwrap(await api.POST("/v1/deals/{deal_id}/ai", { ...dealPath(deal.id), body: { enabled, reason } })),
    enabled ? "Every channel handed back to the AI" : "You took over every channel",
    afterDealChange(deal.id),
  );
}

export function reassignDeal(deal: Deal, userId: string, name: string) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/reassign", { ...dealPath(deal.id), body: { user_id: userId } })), `${deal.number} reassigned to ${name}`, afterDealChange(deal.id));
}

/**
 * Asks the backend to price a quote from the price list. A refusal is returned (not only toasted) so the Quote box
 * can keep the backend's reason on screen until it is read: a toast disappears after a few seconds.
 */
export async function requestQuote(dealId: string): Promise<{ error?: ApiError }> {
  try {
    unwrap(await api.POST("/v1/deals/{deal_id}/quotes", dealPath(dealId)));
    showToast("Quote requested");
    revalidate(...afterDealChange(dealId));
    return {};
  } catch (error) {
    return { error: error instanceof ApiError ? error : new ApiError(0, "Can't reach the server") };
  }
}

const DECISION_MESSAGE: Record<QuoteDecision, string> = {
  approve: "Quote approved",
  correct: "Correction requested",
  reject: "Quote rejected",
};

/** Decided approvals (manager / MD), newest first: who decided, when, and the note. */
export const useDecidedApprovals = (canList: boolean) =>
  useApi(canList ? "approvals:decided" : null, async () => unwrap(await api.GET("/v1/approvals", { params: { query: { status: "decided", limit: PAGE_SIZE } } })).items);

export function decideApproval(approvalId: string, dealId: string, decision: QuoteDecision, note: string) {
  return runAction(
    async () => unwrap(await api.POST("/v1/approvals/{approval_id}/decision", { params: { path: { approval_id: approvalId } }, body: { decision, note: note || null } })),
    DECISION_MESSAGE[decision],
    // Approving a request's revision closes the request on the backend, so the request lists reload too.
    [...afterDealChange(dealId), "approvals", "requests"],
  );
}

/** What the sample backend answers, endpoint by endpoint (CRM_API.md), using the state in demo-store.ts. */
import type { DealStage } from "@/lib/api/client";
import { sampleNextStages } from "@/config/stages";
import { DEMO_STAFF, SENT_STATUSES, demoId, demoUserForEmail } from "./demo-data";
import { samplePdf } from "./demo-pdf";
import {
  type Body,
  type ChangeRequest,
  type DealDetail,
  type QuoteEdits,
  type StaffMember,
  addQuoteVersion,
  applyEdits,
  canSee,
  changeDeal,
  changeRequestsFor,
  currentUser,
  dealById,
  dealNumberOf,
  dealOfApproval,
  empty,
  findVersion,
  getState,
  inboxItems,
  json,
  nowIso,
  problem,
  setCurrentUser,
  summaryOf,
  tokens,
  words,
} from "./demo-store";

const HOUR = 3_600_000;
const STAGE_FLOW: DealStage[] = ["NEW", "QUALIFIED", "QUOTATION", "NEGOTIATION", "READY_TO_CLOSE", "WON"]; // no PAYMENT (#321)

export type Handler = (params: string[], body: Body, query: URLSearchParams) => Response;

/** Who typed the password; becomes the signed-in user once the code step passes. */
let loggingInUser: StaffMember | null = null;
let nextReference = 1;

export function withDeal(handle: (deal: DealDetail, body: Body) => Response): Handler {
  return ([id], body) => {
    const deal = dealById(id);
    return canSee(deal) ? handle(deal, body) : problem(404, "Deal not found");
  };
}

function withRequest(handle: (request: ChangeRequest, deal: DealDetail, body: Body) => Response): Handler {
  return ([id], body) => {
    const request = getState().changeRequests.find((item) => item.id === id);
    const deal = request && dealById(request.deal_id);
    return request && canSee(deal) ? handle(request, deal, body) : problem(404, "Request not found");
  };
}

/** Which change request each revision answers (made with "Revise quote" on the request): approving it closes the request. */
const requestOfRevision = new Map<string, string>();

/** A new version from the edits to `previous` (a deal revision or a change request's). */
function revise(deal: DealDetail, previousId: string | null, edits: Body, summary: string) {
  const previous = (previousId && findVersion(previousId)) || getState().quotes[deal.id][0];
  if (!previous) return problem(422, "There is no quote to revise yet");
  const version = addQuoteVersion(deal, applyEdits(previous, edits as QuoteEdits));
  changeDeal(deal, {}, `${summary}: v${version.version_no} waiting for approval`);
  return json(version, 201);
}

/** The deals board's server filters, applied to the sample deals (value = the newest quote's total in AED). */
function matchesDealQuery(deal: DealDetail, query: URLSearchParams) {
  const requirement = deal.requirements[0];
  const valueAed = Number(getState().quotes[deal.id]?.[0]?.total_aed ?? 0);
  const checks: [string, () => boolean][] = [
    ["stage", () => deal.stage === query.get("stage")],
    ["owner_user_id", () => deal.owner_user_id === query.get("owner_user_id")],
    ["contact_id", () => deal.contact.id === query.get("contact_id")],
    ["country", () => requirement?.delivery_country === query.get("country")],
    ["product_id", () => requirement?.product_id === query.get("product_id")],
    ["min_value_aed", () => valueAed >= Number(query.get("min_value_aed"))],
    ["max_value_aed", () => valueAed <= Number(query.get("max_value_aed"))],
    ["opted_out", () => Boolean(deal.opted_out_at) === (query.get("opted_out") === "true")],
    ["unassigned", () => (deal.owner_user_id === null) === (query.get("unassigned") === "true")],
    // Escalated in the sample: an open change request past its deadline.
    ["escalated", () => getState().changeRequests.some((request) => request.deal_id === deal.id && request.escalated_at !== null) === (query.get("escalated") === "true")],
  ];
  return checks.every(([name, check]) => !query.has(name) || check());
}

const AUTH_ROUTES: [string, RegExp, Handler][] = [
  ["POST", /^\/v1\/auth\/login$/, (_, body) => {
    loggingInUser = demoUserForEmail(String(body.email ?? ""));
    return json({ challenge_token: "demo-challenge-token", methods: ["totp", "email"], totp_enrolled: true, expires_at: new Date(Date.now() + 5 * 60_000).toISOString() });
  }],
  ["POST", /^\/v1\/auth\/mfa\/(totp|email\/verify)$/, ([method]) => {
    const user = loggingInUser ?? demoUserForEmail("");
    setCurrentUser(user);
    // An emailed code signs in without approvals (mfa false), as on the real backend.
    return json(tokens(user, method === "totp"));
  }],
  ["POST", /^\/v1\/auth\/mfa\/email\/send$/, () => empty()],
  ["POST", /^\/v1\/auth\/refresh$/, () => {
    const user = currentUser();
    return user ? json(tokens(user)) : problem(401, "Signed out");
  }],
  ["POST", /^\/v1\/auth\/logout$/, () => (setCurrentUser(null), empty())],
  ["GET", /^\/v1\/auth\/me$/, () => {
    const user = currentUser();
    return user ? json(user) : problem(401, "Signed out");
  }],
  ["POST", /^\/v1\/auth\/password(\/reset\/finish)?$/, () => empty()],
  ["POST", /^\/v1\/auth\/password\/reset\/start$/, () => json({}, 202)],
];

const DEAL_ROUTES: [string, RegExp, Handler][] = [
  ["GET", /^\/v1\/inbox$/, () => json(inboxItems())],
  // CRM-04: the assignee, the manager or the MD closes a task they dealt with; asking again changes nothing.
  ["POST", /^\/v1\/tasks\/([^/]+)\/done$/, ([id]) => {
    const task = getState().tasks.find((item) => item.id === id);
    if (!task) return problem(404, "Task not found");
    const me = currentUser();
    if (me?.role !== "manager" && me?.role !== "md" && task.assigned_user_id !== me?.id) return problem(403, "Only the person it is assigned to, the manager or the MD can close this task");
    if (task.status === "open") Object.assign(task, { status: "done", done_at: nowIso(), done_by: me?.id ?? null });
    return json(task);
  }],
  ["GET", /^\/v1\/approvals$/, (_, __, query) => {
    // status=open (the default) or decided (approved, rejected, corrected), newest decision first.
    const wantsDecided = query.get("status") === "decided";
    const items = getState().approvals.filter((approval) => (wantsDecided ? approval.decided_at !== null : approval.status === "open") && canSee(dealOfApproval(approval)));
    return json({ items: wantsDecided ? items.sort((a, b) => (b.decided_at ?? "").localeCompare(a.decided_at ?? "")) : items, next_cursor: null });
  }],
  ["GET", /^\/v1\/deals$/, (_, __, query) => json({ items: getState().deals.filter(canSee).filter((deal) => matchesDealQuery(deal, query)).map(summaryOf), next_cursor: null })],
  // #180: the board by buyer: the sample's deals grouped by their buyer, newest activity first (before /deals/{id})
  ["GET", /^\/v1\/deals\/buyers$/, (_, __, query) => {
    const byBuyer = new Map<string, DealDetail[]>();
    for (const deal of getState().deals.filter(canSee).filter((item) => matchesDealQuery(item, query))) byBuyer.set(deal.contact.id, [...(byBuyer.get(deal.contact.id) ?? []), deal]);
    const items = [...byBuyer.values()].map((deals) => {
      const { contact } = deals[0];
      return {
        contact_id: contact.id, name: contact.full_name, company: contact.company ?? null, phone: contact.phone_e164 ?? contact.whatsapp_e164 ?? null, email: contact.email ?? null,
        confirmed: Boolean(contact.confirmed), identified: deals[0].buyer_identified, last_activity_at: deals.map((deal) => deal.updated_at).sort().at(-1) ?? nowIso(), deals: deals.map(summaryOf),
      };
    });
    return json({ items: items.sort((a, b) => b.last_activity_at.localeCompare(a.last_activity_at)), next_cursor: null });
  }],
  // next_stages is worked out fresh, so it follows stage moves and accepted quotes (WP-E28).
  ["GET", /^\/v1\/deals\/([^/]+)$/, withDeal((deal) => json({ ...deal, next_stages: sampleNextStages(deal.stage, getState().quotes[deal.id][0]?.status === "accepted") }))],
  ["GET", /^\/v1\/deals\/([^/]+)\/timeline$/, withDeal((deal) => json({ items: getState().timeline[deal.id], next_cursor: null }))],
  // Like the backend (CRM-02): the list comes without lines; GET /v1/quote-versions/{id} has them.
  ["GET", /^\/v1\/deals\/([^/]+)\/quotes$/, withDeal((deal) => json(getState().quotes[deal.id].map((version) => ({ ...version, lines: [] }))))],

  ["POST", /^\/v1\/deals\/([^/]+)\/stage$/, withDeal((deal, body) => {
    const to = body.to as DealStage;
    if (body.expected_version !== deal.version) return problem(409, "Someone else changed this deal. It has been reloaded.");
    if (to === "LOST") {
      if (!body.lost_reason) return problem(422, "A lost deal needs a reason");
      getState().lostFrom[deal.id] = deal.stage;
      changeDeal(deal, { stage: "LOST", lost_reason: body.lost_reason as string, lost_note: (body.lost_note as string) ?? null, ai_enabled: false, ai_paused_reason: null, next_action_at: null }, `Marked lost: ${words(String(body.lost_reason)).toLowerCase()}`);
    } else {
      // A quote the customer accepted skips Negotiation (Quotation -> Ready to close); otherwise one stage at a time.
      const isQuoteAccepted = getState().quotes[deal.id][0]?.status === "accepted";
      if (to === "NEGOTIATION" && isQuoteAccepted) return problem(422, "The customer accepted the quote: move it to Ready to close");
      const isAcceptedSkip = deal.stage === "QUOTATION" && to === "READY_TO_CLOSE" && isQuoteAccepted;
      if (!isAcceptedSkip && STAGE_FLOW.indexOf(to) !== STAGE_FLOW.indexOf(deal.stage) + 1) return problem(422, "Deals move one stage at a time");
      changeDeal(deal, { stage: to }, `Moved to ${words(to).toLowerCase()}`);
    }
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/payments$/, withDeal((deal, body) => {
    // #193 (16 Dec): a payment is recorded on a Ready to close or Won deal and never moves the stage.
    if (deal.stage !== "READY_TO_CLOSE" && deal.stage !== "WON") return problem(422, "A payment is recorded once the deal is ready to close");
    const amount = body.amount ? ` · ${body.currency} ${body.amount}` : "";
    changeDeal(deal, {}, `Payment recorded${amount}`);
    return json({ id: `${deal.id}-p${nextReference++}`, deal_id: deal.id, amount: body.amount ?? null, currency: body.currency ?? null, method: body.method ?? null, reference: body.reference ?? null, paid_on: body.paid_on ?? null }, 201);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/won$/, withDeal((deal, body) => {
    // #321: WON straight from Ready to close; the advance, if any, comes in the same call.
    if (deal.stage !== "READY_TO_CLOSE") return problem(422, "A deal is won from Ready to close");
    const advance = body.advance as { amount?: string | null; currency?: string | null } | null | undefined;
    const paid = advance?.amount ? ` · advance ${advance.currency} ${advance.amount}` : "";
    changeDeal(deal, { stage: "WON", ai_enabled: false, ai_paused_reason: null, next_action_at: null }, `Marked won${paid}`);
    const order = {
      id: demoId("deal", dealNumberOf(deal), 9), number: `O-${dealNumberOf(deal)}`, deal_id: deal.id, status: "in_production", production_started_on: nowIso().slice(0, 10),
      ready_on: null, shipped_on: null, delivered_on: null, tracking_ref: null, created_at: nowIso(), more_lines: 0,
    };
    getState().orders.push(order);
    return json({ ...order, final_quote_version_id: getState().quotes[deal.id][0]?.id ?? deal.id, expected_reorder_date: (body.expected_reorder_date as string) ?? null }, 201);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/reopen$/, withDeal((deal, body) => {
    changeDeal(deal, { stage: getState().lostFrom[deal.id] ?? "QUALIFIED", lost_reason: null, lost_note: null, ai_enabled: false, ai_paused_reason: "human_takeover" }, `Reopened: ${body.reason}`);
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/ai$/, withDeal((deal, body) => {
    const enabled = Boolean(body.enabled);
    // D65: pausing the AI takes over every buyer channel; resuming hands them all back.
    const { contact } = deal;
    const everyChannel = ([["whatsapp", contact.whatsapp_e164], ["email", contact.email], ["phone", contact.phone_e164], ["telegram", contact.telegram_chat_id]] as const).filter(([, value]) => value).map(([channel]) => channel);
    changeDeal(deal, { ai_enabled: enabled, ai_paused_reason: enabled ? null : "human_takeover", taken_over_channels: enabled ? [] : [...everyChannel] }, enabled ? "Handed every channel back to the AI" : "Took over every channel");
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/reassign$/, withDeal((deal, body) => {
    const member = DEMO_STAFF.find((item) => item.id === body.user_id);
    if (!member) return problem(422, "Unknown salesperson");
    changeDeal(deal, { owner_user_id: member.id }, `Reassigned to ${member.full_name}`);
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/offer$/, withDeal((deal, body) => {
    const resumeAi = body.resume_ai !== false;
    changeDeal(deal, resumeAi ? { ai_enabled: true, ai_paused_reason: null } : {}, `Special price approved: ${deal.currency} ${body.unit_price} per unit${resumeAi ? "; handed back to the AI" : ""}`);
    return empty();
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/personal-contact-shared$/, withDeal((deal) => {
    changeDeal(deal, { personal_contact_shared_at: nowIso() }, "Shared a personal contact with the buyer");
    return json(deal);
  })],
  // #168 (16 Dec): the manager or the MD takes a deal over; the one who took it, or the MD, hands it back
  ["POST", /^\/v1\/deals\/([^/]+)\/takeover$/, withDeal((deal) => {
    if (!["manager", "md"].includes(currentUser()?.role ?? "")) return problem(403, "Only the manager or the MD takes a deal over");
    changeDeal(deal, { taken_over_by: currentUser()?.id ?? null }, "Took the deal over");
    return json(deal);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/handback$/, withDeal((deal) => {
    const me = currentUser();
    if (deal.taken_over_by && me?.role !== "md" && deal.taken_over_by !== me?.id) return problem(403, "The person who took the deal over, or the MD, hands it back");
    changeDeal(deal, { taken_over_by: null }, "Handed the deal back");
    return json(deal);
  })],
];

const QUOTE_ROUTES: [string, RegExp, Handler][] = [
  ["GET", /^\/v1\/quote-versions\/([^/]+)$/, ([id]) => {
    const version = findVersion(id);
    return version ? json(version) : problem(404, "Quote version not found");
  }],
  ["POST", /^\/v1\/deals\/([^/]+)\/quotes$/, withDeal((deal) => {
    // 4 Dec (§1.2): a line naming only a website product needs its exact catalogue item; a line needs a quantity.
    const unmatched = deal.requirements.find((line) => !line.product_id && line.spec?.website_product);
    if (unmatched) {
      return problem(422, `the line '${unmatched.product_text}' needs the exact catalogue item before it can be priced: pick it on the deal (or quote it by hand)`, {
        reason: "line_not_matched", requirement_id: unmatched.id, candidates: ["AP-AL-450", "AP-AL-660"],
      });
    }
    const noQuantity = deal.requirements.find((line) => !line.quantity);
    if (noQuantity) return problem(422, `the line '${noQuantity.product_text}' has no quantity yet`, { reason: "line_no_quantity", requirement_id: noQuantity.id });
    // Like the backend's business rule (422 rule_violation): an incomplete requirement can't be priced yet.
    if (deal.missing_fields.length) return problem(422, `The requirement isn't complete, so the price list can't price it: ${deal.missing_fields.join(", ")} missing`, { reason: "incomplete_requirement" });
    const version = addQuoteVersion(deal);
    changeDeal(deal, {}, `Built quote v${version.version_no} from the price list, waiting for approval`, "ai");
    return json(version, 201);
  })],
  // #138 (CRM-09): the staff make the final quote at the sent quote's offer, only after it was sent; never twice.
  ["POST", /^\/v1\/deals\/([^/]+)\/final-quote$/, withDeal((deal, body) => {
    if (!["QUOTATION", "NEGOTIATION"].includes(deal.stage)) return problem(422, "A final quote is made in Quotation or Negotiation", { reason: "stage" });
    const latest = getState().quotes[deal.id][0];
    if (latest?.kind === "final" && latest.status === "pending_approval") return json(latest);
    if (!latest || !SENT_STATUSES.includes(latest.status)) return problem(422, "The latest quote hasn't been sent to the buyer yet", { reason: "quote_not_sent" });
    const version = addQuoteVersion(deal, { kind: "final" });
    const note = typeof body?.note === "string" ? body.note.trim() : "";
    changeDeal(deal, {}, `Made the final quote v${version.version_no}${note ? `: ${note}` : ""}, waiting for Approval 2`);
    return json(version);
  })],
  // CRM-16: the stored PDF the buyer received (here a one-page stand-in); none before the version is sent.
  ["GET", /^\/v1\/quote-versions\/([^/]+)\/pdf$/, ([id]) => {
    const version = findVersion(id);
    if (!version?.pdf_s3_key) return problem(404, "This version has no PDF yet: it is made when the quote is approved and sent", { reason: "not_found" });
    return new Response(samplePdf(`Quotation v${version.version_no} - total ${version.currency} ${version.total}`), { headers: { "Content-Type": "application/pdf" } });
  }],
  ["POST", /^\/v1\/deals\/([^/]+)\/quotes\/revise$/, withDeal((deal, body) => revise(deal, null, body, "Revised the quote"))],
  ["POST", /^\/v1\/deals\/([^/]+)\/quotes\/manual$/, withDeal((deal, body) => {
    const lines = (body.lines as Body[]).map((line) => ({ description: String(line.description), quantity: Number(line.quantity), unitPrice: Number(line.unit_price), unit: String(line.unit ?? "pcs") }));
    const version = addQuoteVersion(deal, { lines, kind: "manual", terms: { delivery_time_text: (body.delivery_time_text as string) ?? null } });
    changeDeal(deal, {}, `Priced a manual quote: v${version.version_no} waiting for approval`);
    return json(version, 201);
  })],
  ["POST", /^\/v1\/approvals\/([^/]+)\/decision$/, ([id], body) => {
    const approval = getState().approvals.find((item) => item.id === id && item.status === "open");
    if (!approval) return problem(404, "This approval is already decided");
    const deal = dealOfApproval(approval);
    const version = findVersion(approval.quote_version_id)!;
    const decision = body.decision as "approve" | "reject" | "correct";
    // like the backend: a correction or a rejection needs a note for the team
    if (decision !== "approve" && !String(body.note ?? "").trim()) return problem(422, "a reject or correction needs a note for the team");
    const me = currentUser();
    Object.assign(approval, { status: { approve: "approved", reject: "rejected", correct: "corrected" }[decision], decided_by: me?.id ?? null, decided_by_name: me?.full_name ?? null, decided_at: nowIso(), decision_note: (body.note as string) ?? null });
    version.status = { approve: "sent", reject: "rejected", correct: "correction_requested" }[decision];
    // #218: the version carries its approval (with the approver's name) and, once approved, when and where it went
    version.approval = { kind: approval.kind, status: approval.status, decided_by: approval.decided_by, decided_by_name: me?.full_name ?? null, decided_at: approval.decided_at, decision_note: approval.decision_note };
    if (decision === "approve") Object.assign(version, { sent_at: nowIso(), sent_channels: [deal.contact.preferred_channel === "email" ? "email" : "whatsapp", ...(deal.contact.email && deal.contact.preferred_channel !== "email" ? ["email"] : [])] });
    if (decision === "approve") version.pdf_s3_key = `quotes/${deal.number}-v${version.version_no}.pdf`;
    changeDeal(deal, {}, `${{ approve: "Approved", reject: "Rejected", correct: "Asked for a correction on" }[decision]} quote v${version.version_no}${body.note ? `: ${body.note}` : ""}`);
    if (decision === "approve") changeDeal(deal, { next_action_at: new Date(Date.now() + 48 * HOUR).toISOString() }, `Sent quote v${version.version_no} to the buyer`, "ai");
    // Like the backend (resolve_for_version): the request this revision answers closes by itself.
    const answered = getState().changeRequests.find((request) => request.id === requestOfRevision.get(version.id) && ["open", "in_progress"].includes(request.status));
    if (decision === "approve" && answered) {
      Object.assign(answered, { status: "resolved", resolved_version_id: version.id, closed_at: nowIso() });
      changeDeal(deal, {}, `Request resolved automatically by quote v${version.version_no}`);
    }
    if (decision === "correct") changeDeal(deal, {}, `Built quote v${addQuoteVersion(deal).version_no}, waiting for approval`, "ai");
    return json(approval);
  }],
];

/** Payments on a won deal and the MD's cost view of a quote (team review, 18 Dec). */
const MONEY_ROUTES: [string, RegExp, Handler][] = [
  ["POST", /^\/v1\/deals\/([^/]+)\/payments$/, withDeal((deal, body) => {
    changeDeal(deal, {}, `Recorded a payment${body.amount ? ` of ${body.amount} ${body.currency ?? deal.currency}` : ""}`);
    return json({ id: `payment-${Date.now()}`, deal_id: deal.id, amount: body.amount ? String(body.amount) : null, currency: (body.currency as string) ?? deal.currency, method: (body.method as string) ?? null, reference: (body.reference as string) ?? null, paid_on: (body.paid_on as string) ?? null }, 201);
  })],
  ["GET", /^\/v1\/quote-versions\/([^/]+)\/costs$/, () => {
    if (currentUser()?.role !== "md") return problem(403, "Only the MD sees the costs");
    return json([{ line_no: 1, material_rate: "412.50", yield_pct: "92.0", unit_cost: "5.84", markup_pct: "18.0", markup_min_pct: "12.0", markup_max_pct: "25.0" }]);
  }],
];

const REQUEST_ROUTES: [string, RegExp, Handler][] = [
  ["GET", /^\/v1\/change-requests$/, (_, __, query) => json(changeRequestsFor(query.get("status") ?? "open", query.get("deal_id")))],
  ["GET", /^\/v1\/change-requests\/([^/]+)$/, withRequest((request) => json(request))],
  // Like the backend: taking the request starts the work (the time limit keeps running).
  ["POST", /^\/v1\/change-requests\/([^/]+)\/start$/, withRequest((request, deal) => {
    Object.assign(request, { status: "in_progress", assigned_to: currentUser()?.id ?? request.assigned_to });
    changeDeal(deal, {}, "Started working on the change request");
    return json(request);
  })],
  ["POST", /^\/v1\/change-requests\/([^/]+)\/revise$/, withRequest((request, deal, body) => {
    const answer = revise(deal, request.quote_version_id, body, "Revised the quote for the change request");
    if (answer.status === 201) requestOfRevision.set(getState().quotes[deal.id][0].id, request.id);
    return answer;
  })],
  ["POST", /^\/v1\/change-requests\/([^/]+)\/resolve$/, withRequest((request, deal, body) => {
    Object.assign(request, { status: "resolved", resolved_version_id: String(body.version_id), closed_at: nowIso() });
    changeDeal(deal, {}, "Resolved the change request");
    return json(request);
  })],
  ["POST", /^\/v1\/change-requests\/([^/]+)\/decline$/, withRequest((request, deal, body) => {
    Object.assign(request, { status: "declined", decline_reason: String(body.reason), closed_at: nowIso() });
    changeDeal(deal, {}, `Declined the change request: ${body.reason}`);
    return json(request);
  })],
];

const BUYER_ROUTES: [string, RegExp, Handler][] = [
  ["POST", /^\/v1\/deals\/([^/]+)\/messages$/, withDeal((deal, body) => {
    if (deal.opted_out_at) return problem(422, "The buyer asked to stop: messages are blocked", { reason: "opt_out" });
    const channel = (body.channel as string) ?? "whatsapp";
    // Tiffin Express has been quiet for over a day, to show WhatsApp's closed 24-hour window.
    if (dealNumberOf(deal) === 1008 && channel === "whatsapp" && !body.reopen_template) return problem(422, "WhatsApp's 24-hour window has closed", { reason: "window_closed" });
    changeDeal(deal, { ai_enabled: false, ai_paused_reason: "human_takeover" }, body.reopen_template ? "Sent the re-open message" : String(body.text), "staff", channel);
    return json({ message_id: `${deal.id}-m${nextReference++}` }, 202);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/call$/, withDeal((deal) => {
    if (deal.opted_out_at) return problem(422, "The buyer asked not to be called", { reason: "opt_out" });
    changeDeal(deal, {}, "Called the buyer from the company number", "staff", "phone");
    return json({ call_id: `${deal.id}-c${nextReference++}` }, 202);
  })],
  ["POST", /^\/v1\/deals\/([^/]+)\/opt-out$/, withDeal((deal, body) => {
    changeDeal(deal, { opted_out_at: nowIso(), ai_enabled: false, ai_paused_reason: "opt_out", next_action_at: null }, `Buyer asked to stop: “${body.words}”`);
    return json(deal);
  })],
  // `status` filters the list, as on the backend (GET /v1/orders?status=…).
  ["GET", /^\/v1\/orders$/, (_, __, query) => json({ items: getState().orders.filter((order) => canSee(dealById(order.deal_id)) && (!query.get("status") || order.status === query.get("status"))), next_cursor: null })],
  ["PATCH", /^\/v1\/deals\/orders\/([^/]+)$/, ([id], body) => {
    const order = getState().orders.find((item) => item.id === id);
    if (!order) return problem(404, "Order not found");
    const status = String(body.status);
    // on_date: the day it happened (empty = today).
    const onDate = (body.on_date as string) || nowIso().slice(0, 10);
    const dateField = ({ ready: "ready_on", shipped: "shipped_on", delivered: "delivered_on" } as Record<string, string>)[status];
    Object.assign(order, { status, tracking_ref: (body.tracking_ref as string) || order.tracking_ref }, dateField ? { [dateField]: onDate } : {});
    const deal = dealById(order.deal_id);
    if (deal) changeDeal(deal, {}, `Order ${order.number}: ${status}`);
    return json({ ...order, final_quote_version_id: (deal && getState().quotes[deal.id][0]?.id) ?? order.id });
  }],
];

export const ROUTES = [...AUTH_ROUTES, ...DEAL_ROUTES, ...QUOTE_ROUTES, ...REQUEST_ROUTES, ...MONEY_ROUTES, ...BUYER_ROUTES];

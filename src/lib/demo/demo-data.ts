/**
 * Sample data in the exact API shapes, used only while the backend can't be reached (see demo-api.ts).
 * The deals are the examples from the client document.
 */
import type { DealStage, Schemas } from "@/lib/api/client";
import { sampleNextStages } from "@/config/stages";

type DealDetail = Schemas["DealDetail"];
type QuoteVersion = Schemas["QuoteVersionOut"];
type TimelineEvent = Schemas["TimelineOut"];
type Approval = Schemas["ApprovalOut"];
type StaffMember = Schemas["UserAdminOut"];
type ChangeRequest = Schemas["ChangeRequestOut"];
type Order = Schemas["OrderRow"];
type Task = Schemas["TaskOut"];

const HOUR = 3_600_000;
const DAY = 86_400_000;
const APPROVAL_HOURS = 3;
const VAT_RATE = 5;
const INR_TO_AED = 0.044;

const staffId = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const STAFF_IDS = { Divya: staffId(1), Arun: staffId(2), Meena: staffId(3), Suresh: staffId(4), Ravi: staffId(5), Admin: staffId(6) };

function staffMember(id: string, full_name: string, role: string): StaffMember {
  const email = `${full_name.split(" ")[0].toLowerCase()}@arifapack.com`;
  return {
    id, email, full_name, role, phone_e164: null, is_active: true, is_away: false, languages: ["en"], countries: ["IN"],
    category_codes: [], alert_channels: ["in_app"], backup_user_id: null, totp_enrolled: true, locked: false, telegram_linked: false,
  };
}

export const DEMO_STAFF: StaffMember[] = [
  staffMember(STAFF_IDS.Divya, "Divya", "sales"),
  staffMember(STAFF_IDS.Arun, "Arun", "sales"),
  // Locked out by wrong passwords, so Settings > Users shows its locked PCs (2.10).
  { ...staffMember(STAFF_IDS.Meena, "Meena", "sales"), locked: true },
  staffMember(STAFF_IDS.Suresh, "Suresh Kumar", "manager"),
  staffMember(STAFF_IDS.Ravi, "Ravi Shankar", "md"),
  staffMember(STAFF_IDS.Admin, "Admin", "admin"),
];

/**
 * Who the demo login signs in as: the email's start picks the role ("sales…", "md…", "admin…"),
 * anything else is the manager, who sees the most.
 */
export function demoUserForEmail(email: string): StaffMember {
  const start = email.trim().toLowerCase();
  const role = ["sales", "md", "admin"].find((prefix) => start.startsWith(prefix)) ?? "manager";
  return DEMO_STAFF.find((member) => member.role === role)!;
}

const UNIT_PRICES: Record<string, number> = {
  "750ml Round Container": 9.2,
  "500ml Rectangular Container": 7.4,
  "1000ml Round Container": 11.5,
  "450ml Foil Container": 6.8,
  "660ml Foil Container": 8.1,
  "250ml Sauce Cup": 2.4,
};

type Channel = "whatsapp" | "email" | "phone";

interface DealSeed {
  number: number;
  company: string;
  contact: string;
  phone: string;
  channel: Channel;
  city: string;
  product: string;
  quantity: number;
  stage: DealStage;
  owner: keyof typeof STAFF_IDS;
  createdDaysAgo: number;
  nextInHours?: number;
  aiPaused?: boolean;
  /** `noDelivery`: the quote has no delivery time yet, so it can't be approved until a revision adds one. */
  quotes?: { unitPrice?: number; status: string; ageHours: number; noDelivery?: true }[];
  lostReason?: string;
  /** Requirement fields still unknown (DealDetail.missing_fields): the backend can't price a quote yet. */
  missing?: string[];
  /** A request the AI could not decide, shown on the deal (DealDetail.open_request). */
  openRequest?: "special_price" | "change_request" | "review";
  /** A basic deal: a product description and one channel, priced by hand ("Pricing needed"). */
  basic?: true;
  /** Channels a person took over from the AI (READY_TO_CLOSE takes the buyer's channel over by itself). */
  takenOver?: Channel[];
  /** Another deal of the same buyer: shares that seed's contact, so the Leads page lists both under one buyer. */
  sameBuyerAs?: number;
  /** When the deal last changed (default: an hour ago). */
  updatedHoursAgo?: number;
  history: [actor: "ai" | "buyer" | "staff", text: string][];
}

const SEEDS: DealSeed[] = [
  { number: 1001, company: "Sri Balaji Caterers", contact: "Ramesh Kumar", phone: "+919841022341", channel: "whatsapp", city: "Chennai", product: "450ml Foil Container", quantity: 20000, stage: "NEW", owner: "Divya", createdDaysAgo: 0, nextInHours: 2,
    history: [["ai", "Started chat on the website"], ["ai", "Matched the 450ml foil container"]] },
  { number: 1002, company: "Green Leaf Restaurants", contact: "Priya Nair", phone: "+919986011872", channel: "email", city: "Bengaluru", product: "660ml Foil Container", quantity: 15000, stage: "NEW", owner: "Suresh", createdDaysAgo: 1, nextInHours: 5,
    history: [["ai", "Enquiry received by email"]] },
  { number: 1003, basic: true, missing: ["delivery_city"], company: "Madurai Mess Foods", contact: "Selvam P", phone: "+919443376120", channel: "whatsapp", city: "Madurai", product: "500ml Rectangular Container", quantity: 30000, stage: "QUALIFIED", owner: "Meena", createdDaysAgo: 2, nextInHours: 20,
    history: [["ai", "Started chat on the website"], ["ai", "Qualified: score 82"]] },
  { number: 1004, company: "Kovai Cloud Kitchens", contact: "Vignesh R", phone: "+919003155408", channel: "whatsapp", city: "Coimbatore", product: "1000ml Round Container", quantity: 25000, stage: "QUOTATION", owner: "Divya", createdDaysAgo: 3, nextInHours: 1,
    quotes: [{ status: "pending_approval", ageHours: 2 }], history: [["ai", "Qualified: score 76"], ["ai", "Built the quote from the price list, waiting for approval"]] },
  { number: 1005, company: "FreshBox Meals", contact: "Sneha Reddy", phone: "+919849030217", channel: "email", city: "Hyderabad", product: "750ml Round Container", quantity: 40000, stage: "QUOTATION", owner: "Arun", createdDaysAgo: 5, nextInHours: -6,
    quotes: [{ status: "accepted", ageHours: 50 }], history: [["ai", "Built the quote"], ["staff", "Approved the quote"], ["ai", "Sent the quote by email"], ["buyer", "Accepted the quote"]] },
  { number: 1045, openRequest: "special_price", company: "Annapoorna Ready Foods", contact: "Karthik Raman", phone: "+919789041256", channel: "whatsapp", city: "Coimbatore", product: "750ml Round Container", quantity: 50000, stage: "NEGOTIATION", owner: "Divya", createdDaysAgo: 6, nextInHours: 2,
    quotes: [{ unitPrice: 9.4, status: "superseded", ageHours: 96 }, { status: "superseded", ageHours: 70 }, { unitPrice: 8.7, status: "pending_approval", ageHours: 1, noDelivery: true }],
    history: [["ai", "Sent the quote on WhatsApp"], ["buyer", "Asked for ₹8.50 per piece"], ["ai", "Below the AI limit: ₹8.70 counter-offer sent for approval"]] },
  { number: 1007, takenOver: ["phone"], company: "Spice Route Catering", contact: "Joseph Mathew", phone: "+919447066231", channel: "phone", city: "Kochi", product: "450ml Foil Container", quantity: 60000, stage: "READY_TO_CLOSE", owner: "Meena", createdDaysAgo: 9, nextInHours: 4,
    quotes: [{ unitPrice: 6.6, status: "accepted", ageHours: 30 }], history: [["ai", "Agreed at ₹6.60"], ["buyer", "Accepted the quote"]] },
  { number: 1008, company: "Tiffin Express", contact: "Amit Deshpande", phone: "+919822047195", channel: "whatsapp", city: "Pune", product: "250ml Sauce Cup", quantity: 100000, stage: "READY_TO_CLOSE", owner: "Arun", createdDaysAgo: 12, nextInHours: 26, aiPaused: true,
    quotes: [{ status: "accepted", ageHours: 80 }], history: [["buyer", "Accepted the quote"], ["staff", "Sent the proforma invoice"]] },
  // Two more deals of Amit Deshpande (Tiffin Express), to show one buyer with several deals on the Leads page.
  { number: 1011, sameBuyerAs: 1008, company: "Tiffin Express", contact: "Amit Deshpande", phone: "+919822047195", channel: "whatsapp", city: "Pune", product: "450ml Foil Container", quantity: 30000, stage: "QUOTATION", owner: "Arun", createdDaysAgo: 4, nextInHours: 6, updatedHoursAgo: 5,
    quotes: [{ status: "sent", ageHours: 20 }], history: [["buyer", "Also needs 30,000 foil containers"], ["ai", "Sent the quote on WhatsApp"]] },
  { number: 1012, sameBuyerAs: 1008, company: "Tiffin Express", contact: "Amit Deshpande", phone: "+919822047195", channel: "whatsapp", city: "Pune", product: "500ml Rectangular Container", quantity: 20000, stage: "WON", owner: "Arun", createdDaysAgo: 45, updatedHoursAgo: 24 * 30,
    quotes: [{ status: "accepted", ageHours: 24 * 32 }], history: [["buyer", "Accepted the quote"], ["staff", "Payment received"]] },
  { number: 1009, company: "Royal Feast Banquets", contact: "Farhan Ali", phone: "+919884090314", channel: "phone", city: "Chennai", product: "660ml Foil Container", quantity: 35000, stage: "WON", owner: "Meena", createdDaysAgo: 20,
    quotes: [{ status: "accepted", ageHours: 300 }], history: [["staff", "Payment received"], ["ai", "Reorder check-in set for 2 months"]] },
  { number: 1010, company: "QuickBite Foods", contact: "Rohit Shah", phone: "+919820058831", channel: "email", city: "Mumbai", product: "500ml Rectangular Container", quantity: 18000, stage: "LOST", owner: "Divya", createdDaysAgo: 15, lostReason: "price_too_high",
    quotes: [{ status: "sent", ageHours: 200 }], history: [["ai", "Sent the quote by email"], ["staff", "Marked lost: price too high"]] },
];

export const demoId = (kind: "deal" | "quote" | "approval" | "contact", n: number, version = 0) =>
  `00000000-0000-4000-${{ deal: "a", quote: "b", approval: "c", contact: "d" }[kind]}000-${String(n).padStart(8, "0")}${String(version).padStart(4, "0")}`;

const toIso = (ms: number) => new Date(ms).toISOString();
const toDate = (ms: number) => toIso(ms).slice(0, 10);

export interface QuoteLineDraft {
  description: string;
  quantity: number;
  unitPrice: number;
  unit?: string;
}

const SAMPLE_CARTON = 500;
/** Versions the buyer received (sent, then maybe accepted). */
export const SENT_STATUSES = ["sent", "accepted"];

/** Clauses on D-1045's quotes (team review, 21 Dec), so the Clauses section can be seen with sample data. */
const SAMPLE_CLAUSES = [
  "Prices are valid for 7 days from the quotation date.",
  "Delivery dates are estimates and are confirmed by our team when the order is placed.",
  "Ex works (EXW) factory; freight can be quoted separately.",
];

/** One quote version (the backend builds every quote; the demo copies that): priced from the list, or by hand. */
export function buildQuoteVersion(dealNumber: number, version: number, lines: QuoteLineDraft[], status: string, createdMs: number, kind = "price_list"): QuoteVersion {
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const vat = (subtotal * VAT_RATE) / 100;
  return {
    id: demoId("quote", dealNumber, version), quote_id: demoId("quote", dealNumber), version_no: version, kind, status, currency: "INR",
    subtotal: subtotal.toFixed(2), vat_rate: String(VAT_RATE), vat_amount: vat.toFixed(2), total: (subtotal + vat).toFixed(2), total_aed: ((subtotal + vat) * INR_TO_AED).toFixed(2),
    incoterm: "EXW", validity_days: 15, valid_until: toDate(createdMs + 15 * DAY), clauses: dealNumber === 1045 ? SAMPLE_CLAUSES : [], approver_summary: null,
    delivery_time_text: "10–12 days", delivery_place: null, payment_terms_text: null,
    // A quote the buyer received has its stored PDF (CRM-16).
    pdf_s3_key: SENT_STATUSES.includes(status) ? `quotes/${dealNumber}-v${version}.pdf` : null, created_at: toIso(createdMs),
    sent_channels: SENT_STATUSES.includes(status) ? ["whatsapp"] : [],
    lines: lines.map((line, index) => ({
      line_no: index + 1, line_type: "product", description: line.description, quantity: String(line.quantity), unit: line.unit ?? "pcs",
      unit_price: line.unitPrice.toFixed(2), line_total: (line.unitPrice * line.quantity).toFixed(2),
      // CRM-03 (#114): pieces with cartons and the carton price; a hand-priced (manual) line has no carton size.
      ...(kind === "manual" ? {} : { brand: "Arifaa", carton_qty: SAMPLE_CARTON, cartons: String(Math.ceil(line.quantity / SAMPLE_CARTON)), carton_price: (line.unitPrice * SAMPLE_CARTON).toFixed(2) }),
    })),
  };
}

export function buildApproval(version: QuoteVersion, dealNumber: number, ownerId: string, submittedMs: number): Approval {
  return {
    id: demoId("approval", dealNumber, version.version_no), quote_version_id: version.id, kind: "quote", required_role: "sales", assigned_user_id: ownerId, approver_user_id: null,
    status: "open", submitted_at: toIso(submittedMs), deadline_at: toIso(submittedMs + APPROVAL_HOURS * HOUR), decided_by: null, decided_at: null, decision_note: null,
  };
}

export const unitPriceOf = (product: string) => UNIT_PRICES[product] ?? 5;

export interface DemoState {
  deals: DealDetail[];
  /** Newest version first, as the API answers. */
  quotes: Record<string, QuoteVersion[]>;
  /** Newest event first, as the API answers. */
  timeline: Record<string, TimelineEvent[]>;
  approvals: Approval[];
  companyByDeal: Record<string, string>;
  changeRequests: ChangeRequest[];
  orders: Order[];
  /** CRM-04 inbox tasks a person closes (open ones show in the inbox). */
  tasks: Task[];
  /** The stage a lost deal was lost from, for Reopen. */
  lostFrom: Record<string, DealStage>;
}

export function createDemoState(now: number): DemoState {
  const state: DemoState = { deals: [], quotes: {}, timeline: {}, approvals: [], companyByDeal: {}, lostFrom: {}, changeRequests: [], orders: [], tasks: [] };
  let eventId = 1;

  for (const seed of SEEDS) {
    const id = demoId("deal", seed.number);
    const ownerId = STAFF_IDS[seed.owner];
    const createdMs = now - seed.createdDaysAgo * DAY - 3 * HOUR;
    const isClosed = seed.stage === "WON" || seed.stage === "LOST";
    const aiEnabled = !isClosed && !seed.aiPaused;

    state.companyByDeal[id] = seed.company;
    if (seed.stage === "LOST") state.lostFrom[id] = "QUOTATION";
    state.deals.push({
      id, number: `D-${seed.number}`, stage: seed.stage, ai_enabled: aiEnabled, ai_paused_reason: aiEnabled || isClosed ? null : "human_takeover", currency: "INR", concessions_used: 0,
      next_action_at: seed.nextInHours === undefined ? null : toIso(now + seed.nextInHours * HOUR), owner_user_id: ownerId, taken_over_by: null, opted_out_at: null, version: 1, updated_at: toIso(now - (seed.updatedHoursAgo ?? 1) * HOUR),
      quotation_in_progress: false, buyer_confirmed: false, buyer_identified: true,
      contact: {
        id: demoId("contact", seed.sameBuyerAs ?? seed.number), full_name: seed.contact, phone_e164: seed.phone, whatsapp_e164: seed.channel === "whatsapp" ? seed.phone : null,
        email: `${seed.contact.split(" ")[0].toLowerCase()}@${seed.company.toLowerCase().replace(/[^a-z]/g, "")}.in`, preferred_channel: seed.channel, language: "en", timezone: "Asia/Kolkata", phone_status: "valid", company_id: null, confirmed: false,
        telegram_chat_id: null,
      },
      requirements: [{ id: `${id}-r`, product_id: null, product_text: seed.product, spec: {}, quantity: String(seed.quantity), unit: "pcs", delivery_country: "IN", delivery_city: seed.city, needed_by: toDate(createdMs + 30 * DAY) }],
      missing_fields: seed.missing ?? [], lost_reason: seed.lostReason ?? null, lost_note: null,
      ai_summary: `${seed.contact} from ${seed.company} needs ${seed.quantity.toLocaleString("en-IN")} × ${seed.product}, delivered to ${seed.city}.`, ai_summary_at: toIso(now - HOUR),
      personal_contact_shared_at: null,
      next_stages: sampleNextStages(seed.stage, (seed.quotes ?? []).at(-1)?.status === "accepted"), followups_paused_at: null, auto_refresh_quote: false, taken_over_channels: seed.takenOver ?? [], open_request: seed.openRequest ?? null, qualification: seed.basic ? "basic" : "full",
    });

    const versions = (seed.quotes ?? []).map((quote, index) => ({
      ...buildQuoteVersion(seed.number, index + 1, [{ description: seed.product, quantity: seed.quantity, unitPrice: quote.unitPrice ?? unitPriceOf(seed.product) }], quote.status, now - quote.ageHours * HOUR),
      ...(quote.noDelivery && { delivery_time_text: null }),
    }),
    );
    for (const version of versions) {
      if (version.status === "pending_approval") state.approvals.push(buildApproval(version, seed.number, ownerId, new Date(version.created_at).getTime()));
    }
    state.quotes[id] = versions.reverse();

    // Spread the history evenly so the latest entry lands an hour ago.
    const step = (now - HOUR - createdMs) / seed.history.length;
    state.timeline[id] = seed.history
      .map(([actor, summary], index): TimelineEvent => ({
        id: eventId++, kind: actor === "staff" ? "action" : "message", channel: actor === "staff" ? null : seed.channel, direction: actor === "buyer" ? "in" : actor === "ai" ? "out" : null,
        summary, actor_type: actor, actor_id: actor === "staff" ? ownerId : null, at: toIso(createdMs + step * (index + 1)),
      }))
      .reverse();
  }

  addLineExamples(state);
  state.changeRequests = createChangeRequests(state, now);
  state.tasks = createTasks(state, now);
  state.orders = [
    {
      // Delivered, so its flow is complete and it shows on Order history (bug 16).
      id: demoId("deal", 1009, 9), number: "O-1009", deal_id: demoId("deal", 1009), status: "delivered", production_started_on: toDate(now - 9 * DAY),
      ready_on: toDate(now - 6 * DAY), shipped_on: toDate(now - 4 * DAY), delivered_on: toDate(now - 1 * DAY), tracking_ref: "DXB-448120", created_at: toIso(now - 10 * DAY),
    },
  ];
  return state;
}

/**
 * 4 Dec (Bug_Fix_1 §1.1–1.2): D-1045 holds two lines (container and lid, with the item's units and cartons);
 * D-1001's line names only a website product, so "Request quote" asks for the exact catalogue item.
 */
function addLineExamples(state: DemoState) {
  const multiLine = state.deals.find((deal) => deal.number === "D-1045");
  if (multiLine) {
    const [container] = multiLine.requirements;
    container.spec = { erp_units: "100", cartons: 100, carton_pcs: 500, carton_plan: "confirmed" };
    multiLine.requirements.push({
      ...container, id: `${multiLine.id}-r2`, product_text: "Lid for 750ml Round Container",
      spec: { erp_units: "50", cartons: 50, carton_pcs: 1000, carton_plan: "suggested" },
    });
  }
  const websiteLine = state.deals.find((deal) => deal.number === "D-1001")?.requirements[0];
  if (websiteLine) Object.assign(websiteLine, { product_id: null, product_text: "Foil Container & Lid (website product)", spec: { website_product: "foil-container-lid" } });
}

/** Two buyers asking to change a quote (§13): one waiting, one already being worked on and past its SLA. */
function createChangeRequests(state: DemoState, now: number): ChangeRequest[] {
  const request = (dealNumber: number, patch: Partial<ChangeRequest>): ChangeRequest => {
    const dealId = demoId("deal", dealNumber);
    return {
      id: demoId("approval", dealNumber, 900), deal_id: dealId, quote_version_id: state.quotes[dealId][0]?.id ?? null, type: "change", buyer_text: "", buyer_text_en: null, fields: [],
      ai_notes: null, status: "open", assigned_to: state.deals.find((deal) => deal.id === dealId)?.owner_user_id ?? null, sla_due_at: toIso(now + 3 * HOUR), escalated_at: null,
      resolved_version_id: null, decline_reason: null, created_at: toIso(now - HOUR), ...patch,
    };
  };
  return [
    request(1045, {
      type: "price_and_quantity", buyer_text: "Can you do ₹8.50 per piece if we take 60,000?",
      fields: [{ field: "quantity", current: "50,000", requested: "60,000 pieces of the 750ml round container (instead of the quoted 50,000 pieces)" }, { field: "unit_price", current: "₹8.70", requested: "₹8.50" }],
      ai_notes: "₹8.50 is below the minimum for this quantity: the manager decides.",
    }),
    request(1005, {
      type: "delivery", buyer_text: "Can we get delivery by the 25th of this month?",
      fields: [{ field: "delivery_time", current: "10–12 days", requested: "By the 25th" }], status: "in_progress",
      sla_due_at: toIso(now - HOUR), created_at: toIso(now - 5 * HOUR),
    }),
  ];
}

/** The same inbox types the real backend sends (team screenshot, 17 Dec): pricing needed, AI review, final quote needed, buyer message. */
function createTasks(state: DemoState, now: number): Task[] {
  const task = (dealNumber: number, kind: string, dueInHours: number, idSuffix = 800): Task => {
    const dealId = demoId("deal", dealNumber);
    return {
      id: demoId("approval", dealNumber, idSuffix), deal_id: dealId, kind, status: "open", assigned_user_id: state.deals.find((deal) => deal.id === dealId)?.owner_user_id ?? null,
      due_at: toIso(now + dueInHours * HOUR), created_at: toIso(now - 2 * HOUR), done_at: null, done_by: null,
    };
  };
  return [
    task(1001, "pricing_needed", -3),
    task(1002, "pricing_needed", 2),
    task(1003, "ai_review", -1),
    task(1005, "final_quote_needed", 4),
    task(1045, "buyer_message", -2),
    task(1007, "buyer_message", 6),
    // On the delivered order's deal: moves from the Inbox to Order history.
    task(1009, "pricing_needed", -24),
    // Team (24 Dec): a long title like the real backend's, first in Waiting for you, to check that a long row wraps.
    task(1045, "closing_reminder", 48, 801),
  ];
}

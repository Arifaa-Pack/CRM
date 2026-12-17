"use client";

import { Bot, Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { can } from "@/config/roles";
import { LOST_REASONS, type LostReason, isClosedStage, nextStageOf, stageLabel } from "@/config/stages";
import { type DealDetail, isAcceptedQuote, moveDeal, reassignDeal, reopenDeal, setAiEnabled, useQuotes } from "@/lib/api/crm";
import { setSpecialPrice, setTakeover, useQuoteVersion } from "@/lib/api/deal-work";
import { formatRelative, humanize } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { DateInput, FormCard, TextArea, TextInput } from "@/components/forms";
import { QuoteValues } from "@/components/deal/QuotePanel";
import { Button, enterDelay } from "@/components/ui";

const FIELD = "glass h-10 rounded-full px-4 text-sm shadow-sm outline-none transition-shadow placeholder:text-neutral-400 focus:border-black focus:shadow-md";

/** A small inline form: one text field, a confirm and a cancel. */
function InlineForm({ children, canSubmit, submitLabel, onSubmit, onCancel }: { children: React.ReactNode; canSubmit: boolean; submitLabel: string; onSubmit: () => void; onCancel: () => void }) {
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) onSubmit();
      }}
    >
      {children}
      <Button type="submit" disabled={!canSubmit}>
        {submitLabel}
      </Button>
      <Button type="button" variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}

/** §15.1: the salesperson confirms the advance. Every detail is optional; an amount needs its currency. */
function PaymentForm({ deal, onClose }: { deal: DealDetail; onClose: () => void }) {
  const [payment, setPayment] = useState({ amount: "", currency: deal.currency, method: "", reference: "", paid_on: "", note: "" });
  const update = (patch: Partial<typeof payment>) => setPayment((current) => ({ ...current, ...patch }));
  const optional = (value: string) => value.trim() || null;

  return (
    <FormCard
      title="Confirm advance payment"
      submitLabel="Confirm payment"
      canSubmit={!payment.amount || payment.currency.trim().length === 3}
      onCancel={onClose}
      onSubmit={() =>
        void moveDeal(deal, "PAYMENT", {
          payment: {
            amount: optional(payment.amount),
            currency: payment.amount ? payment.currency.trim().toUpperCase() : null,
            method: optional(payment.method),
            reference: optional(payment.reference),
            paid_on: optional(payment.paid_on),
            note: optional(payment.note),
          },
        }).then((result) => result && onClose())
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <TextInput label="Amount" type="number" min="0.01" step="any" value={payment.amount} onChange={(event) => update({ amount: event.target.value })} />
        <TextInput label="Currency" value={payment.currency} onChange={(event) => update({ currency: event.target.value })} maxLength={3} />
        <TextInput label="Method" placeholder="Bank transfer" value={payment.method} onChange={(event) => update({ method: event.target.value })} maxLength={100} />
        <DateInput label="Paid on" value={payment.paid_on} onChange={(event) => update({ paid_on: event.target.value })} />
        <TextInput label="Reference" className="col-span-2" value={payment.reference} onChange={(event) => update({ reference: event.target.value })} maxLength={200} />
      </div>
      <TextArea label="Note" rows={2} value={payment.note} onChange={(event) => update({ note: event.target.value })} maxLength={2000} />
    </FormCard>
  );
}

/**
 * §15.2: WON is a human step; the expected re-order date is optional. The order record is created.
 * The quote being closed is shown first; afterwards the quote the order was made from (final_quote_version_id),
 * loaded from the backend, with a warning if it isn't the one that was shown.
 */
function WonForm({ deal, onClose }: { deal: DealDetail; onClose: () => void }) {
  const [reorderDate, setReorderDate] = useState("");
  const { data: quotes } = useQuotes(deal.id);
  const [shownQuoteId, setShownQuoteId] = useState<string | null>(null);
  const [order, setOrder] = useState<{ number: string; final_quote_version_id: string } | null>(null);
  const { data: finalQuote } = useQuoteVersion(order?.final_quote_version_id ?? null);
  // CRM-02: the list may come without lines, so the quote shown is loaded on its own.
  const { data: currentQuote } = useQuoteVersion(quotes?.[0]?.id ?? null);

  if (order) {
    return (
      <div className="animate-enter space-y-4 rounded-3xl border border-neutral-200 bg-white/60 p-5">
        <p className="text-sm font-semibold">
          Won · order {order.number}
          {finalQuote && ` from quote v${finalQuote.version_no}`}
        </p>
        {order.final_quote_version_id !== shownQuoteId && <p className="text-sm font-medium">The order was made from a different quote than the one shown: these are its values.</p>}
        {finalQuote ? <QuoteValues quote={finalQuote} /> : <div className="h-24 animate-pulse rounded-2xl bg-neutral-100" />}
        <Button onClick={onClose}>Done</Button>
      </div>
    );
  }

  return (
    <FormCard
      title="Mark won"
      submitLabel="Mark won"
      onCancel={onClose}
      onSubmit={() => {
        setShownQuoteId(currentQuote?.id ?? null);
        void moveDeal(deal, "WON", { won: { expected_reorder_date: reorderDate || null } }).then((result) => {
          const created = result as { number: string; final_quote_version_id: string } | undefined;
          if (created?.final_quote_version_id) setOrder(created);
          else if (result) onClose();
        });
      }}
    >
      {currentQuote ? <QuoteValues quote={currentQuote} /> : <p className="text-sm text-neutral-500">{quotes && !quotes.length ? "This deal has no quote." : "Loading the quote…"}</p>}
      <DateInput label="Expected re-order (optional)" value={reorderDate} onChange={(event) => setReorderDate(event.target.value)} />
    </FormCard>
  );
}

/** §12 below-minimum alert (manager / MD): approve a special unit price the AI may then state to the buyer. */
function SpecialPriceForm({ deal, onClose }: { deal: DealDetail; onClose: () => void }) {
  const [unitPrice, setUnitPrice] = useState("");
  const [resumeAi, setResumeAi] = useState(true);
  return (
    <FormCard
      title="Approve a special price"
      submitLabel="Approve price"
      canSubmit={Number(unitPrice) > 0}
      onCancel={onClose}
      onSubmit={() => void setSpecialPrice(deal.id, unitPrice, resumeAi).then((result) => result !== undefined && onClose())}
    >
      <p className="text-sm text-neutral-500">It can be below the usual range. The AI may then quote it to the buyer.</p>
      <TextInput label={`Unit price (${deal.currency})`} type="number" min="0.0001" step="any" autoFocus value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} />
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={resumeAi} onChange={(event) => setResumeAi(event.target.checked)} className="size-4 accent-black" /> Hand the chat back to the AI
      </label>
    </FormCard>
  );
}

/** Move forward, mark lost (with a reason from the list), or reopen a lost deal (manager / MD). */
export function StageActions({ deal }: { deal: DealDetail }) {
  const { role } = useSession();
  const [mode, setMode] = useState<"IDLE" | "LOST" | "REOPEN" | "PAYMENT" | "WON" | "OFFER" | "MOVE">("IDLE");
  const [lostReason, setLostReason] = useState<LostReason | "">("");
  const [text, setText] = useState("");
  const { data: quotes } = useQuotes(deal.id);
  // Once the customer accepted the newest quote, the next step is Ready to close, never Negotiation.
  // WP-E28 (4 Dec): the deal lists the moves that will work (next_stages); an answer without it falls back to the
  // usual next stage.
  const allowed = Array.isArray(deal.next_stages) ? deal.next_stages : null;
  const nextStage = allowed ? (allowed.find((stage) => stage !== "LOST") ?? null) : nextStageOf(deal.stage, isAcceptedQuote(quotes?.[0]));
  const canMarkLost = !allowed || allowed.includes("LOST");

  const close = () => {
    setMode("IDLE");
    setLostReason("");
    setText("");
  };

  if (mode === "LOST") {
    return (
      <InlineForm canSubmit={lostReason !== ""} submitLabel="Mark lost" onCancel={close} onSubmit={() => void moveDeal(deal, "LOST", { lost: { reason: lostReason as LostReason, note: text.trim() } }).then(close)}>
        <select autoFocus value={lostReason} onChange={(event) => setLostReason(event.target.value as LostReason)} aria-label="Reason" className={FIELD}>
          <option value="">Reason</option>
          {LOST_REASONS.map((reason) => (
            <option key={reason.id} value={reason.id}>
              {reason.label}
            </option>
          ))}
        </select>
        <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Note (optional)" className={`${FIELD} w-56`} />
      </InlineForm>
    );
  }

  if (mode === "REOPEN") {
    return (
      <InlineForm canSubmit={text.trim() !== ""} submitLabel="Reopen" onCancel={close} onSubmit={() => void reopenDeal(deal, text.trim()).then(close)}>
        <input autoFocus value={text} onChange={(event) => setText(event.target.value)} placeholder="Reason" className={`${FIELD} w-64`} />
      </InlineForm>
    );
  }

  if (mode === "MOVE") {
    return nextStage ? (
      <InlineForm canSubmit submitLabel={`Move to ${stageLabel(nextStage)}`} onCancel={close} onSubmit={() => void moveDeal(deal, nextStage, { reason: text }).then(close)}>
        <input autoFocus value={text} onChange={(event) => setText(event.target.value)} placeholder="Reason (optional)" maxLength={500} className={`${FIELD} w-64`} />
      </InlineForm>
    ) : null;
  }

  if (mode === "PAYMENT") return <PaymentForm deal={deal} onClose={close} />;
  if (mode === "WON") return <WonForm deal={deal} onClose={close} />;
  if (mode === "OFFER") return <SpecialPriceForm deal={deal} onClose={close} />;

  if (deal.stage === "LOST") {
    return can(role, "REOPEN_DEALS") ? <Button onClick={() => setMode("REOPEN")}>Reopen</Button> : null;
  }
  if (isClosedStage(deal.stage)) return null;

  // Payment and WON are human steps with their own details (§15).
  const needsForm = nextStage === "PAYMENT" || nextStage === "WON";
  const canMove = nextStage && (!needsForm || can(role, "CONFIRM_PAYMENT"));
  const canTakeOver = can(role, "TAKE_OVER_DEALS");

  return (
    <div className="flex flex-wrap gap-2">
      {/* The next step comes first and is the only black button, so it stands out from the extra actions. */}
      {canMove && (
        <Button
          onClick={() => {
            if (needsForm) setMode(nextStage as "PAYMENT" | "WON");
            // Moving to Quotation needs no reason: one click moves it.
            else if (nextStage === "QUOTATION") void moveDeal(deal, nextStage);
            else setMode("MOVE");
          }}
        >
          Move to {stageLabel(nextStage)}
        </Button>
      )}
      {canTakeOver && (
        <Button variant="secondary" onClick={() => void setTakeover(deal, !deal.taken_over_by)}>
          {deal.taken_over_by ? "Hand back deal" : "Take over deal"}
        </Button>
      )}
      {can(role, "SET_SPECIAL_PRICE") && (
        <Button variant="secondary" onClick={() => setMode("OFFER")}>
          Special price
        </Button>
      )}
      {canMarkLost && (
        <Button variant="secondary" onClick={() => setMode("LOST")}>
          Mark lost
        </Button>
      )}
    </div>
  );
}

/** Owner name; manager and MD can reassign to another salesperson right here. */
export function OwnerValue({ deal }: { deal: DealDetail }) {
  const { role } = useSession();
  const { nameOf, staff } = useStaffNames();
  const owner = nameOf(deal.owner_user_id);
  const salespeople = staff?.filter((member) => member.role === "sales" && member.is_active) ?? [];

  if (!can(role, "REASSIGN_DEALS") || salespeople.length === 0) return owner;
  return (
    <OwnerMenu
      ownerName={deal.owner_user_id ? owner : "Unassigned"}
      ownerId={deal.owner_user_id}
      salespeople={salespeople}
      onPick={(member) => void reassignDeal(deal, member.id, member.full_name)}
    />
  );
}

type Salesperson = { id: string; full_name: string };

/** The owner's name as a button; it opens a small list of salespeople. Drawn on the page body so the card never cuts it off. */
function OwnerMenu({ ownerName, ownerId, salespeople, onPick }: { ownerName: string; ownerId: string | null | undefined; salespeople: Salesperson[]; onPick: (member: Salesperson) => void }) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const close = useCallback(() => setPosition(null), []);
  useDismiss(buttonRef, position !== null, close, menuRef);

  // The menu is fixed to the screen, so close it when the page scrolls or resizes instead of leaving it behind.
  useEffect(() => {
    if (!position) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [position, close]);

  const toggle = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (position || !rect) return close();
    setPosition({ top: rect.bottom + 8, left: Math.max(16, Math.min(rect.left, window.innerWidth - MENU_WIDTH - 16)) });
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={position !== null}
        aria-label={`Salesperson: ${ownerName}. Change`}
        className={`press mt-1 -ml-2 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 outline-none transition-colors hover:bg-black/5 focus-visible:bg-black/5 ${position ? "bg-black/5" : ""}`}
      >
        <span className="truncate">{ownerName}</span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${position ? "rotate-180" : ""}`} />
      </button>
      {position &&
        createPortal(
          <ul
            ref={menuRef}
            role="menu"
            style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
            className="animate-enter fixed z-50 max-h-72 overflow-y-auto rounded-3xl bg-white p-2 shadow-2xl ring-1 ring-black/5"
          >
            {salespeople.map((member) => {
              const isOwner = member.id === ownerId;
              return (
                <li key={member.id} role="none">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={isOwner}
                    onClick={() => {
                      close();
                      if (!isOwner) onPick(member);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-left text-sm outline-none transition-colors hover:bg-neutral-100 focus-visible:bg-neutral-100"
                  >
                    <span className="min-w-0 flex-1 truncate">{member.full_name}</span>
                    {isOwner && <Check className="size-4 shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </>
  );
}

const MENU_WIDTH = 240;

/** Who is talking to the buyer, the AI's summary, and taking over (or handing back) every channel at once. */
export function AiCard({ deal, now }: { deal: DealDetail; now: number | null }) {
  const { role } = useSession();
  // A stop from the buyer can never be lifted from here (§8.1).
  const canToggle = can(role, "TOGGLE_AI") && !isClosedStage(deal.stage) && deal.ai_paused_reason !== "opt_out";

  return (
    <div className="group animate-enter lift panel-dark space-y-4 p-5" style={enterDelay(3)}>
      <div className="flex items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-black transition-transform duration-500 group-hover:scale-110 group-hover:rotate-[-10deg]">
          <Bot className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-neutral-400">AI</p>
          <p className="mt-0.5 text-lg font-light tracking-tight">{deal.ai_enabled ? "On" : `Paused${deal.ai_paused_reason ? ` · ${humanize(deal.ai_paused_reason)}` : ""}`}</p>
        </div>
        {canToggle && (
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <button onClick={() => void setAiEnabled(deal, !deal.ai_enabled)} className="press rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200">
              {/* Every channel at once; one channel at a time is in the Controls panel. */}
              {deal.ai_enabled ? "Take over all channels" : "Hand back all channels"}
            </button>
            {/* AiToggleIn.reason: pause for an exception (something unusual) rather than to take over the chat. */}
            {deal.ai_enabled && (
              <button onClick={() => void setAiEnabled(deal, false, "exception")} className="press rounded-full px-3 py-1 text-[11px] text-neutral-400 hover:bg-white/10 hover:text-white">
                Pause (exception)
              </button>
            )}
          </div>
        )}
      </div>
      {deal.ai_summary && (
        <div className="border-t border-white/15 pt-4">
          <p className="text-sm leading-relaxed text-neutral-200 wrap-anywhere">{deal.ai_summary}</p>
          {deal.ai_summary_at && now !== null && <p className="mt-2 text-xs text-neutral-500">{formatRelative(deal.ai_summary_at, now)}</p>}
        </div>
      )}
    </div>
  );
}

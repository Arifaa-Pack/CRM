"use client";

import { Bot, Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { can } from "@/config/roles";
import { LOST_REASONS, type LostReason, isClosedStage, isForwardMove, nextStageOf, stageLabel } from "@/config/stages";
import { type DealDetail, isAcceptedQuote, moveDeal, reassignDeal, reopenDeal, setAiEnabled, useQuotes } from "@/lib/api/crm";
import { setSpecialPrice, setTakeover, useQuoteVersion } from "@/lib/api/deal-work";
import { formatRelative, pauseReasonLabel } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { DateInput, FormCard, TextInput } from "@/components/forms";
import { QuoteValues } from "@/components/deal/QuotePanel";
import { ConfirmButton, ConfirmDialog } from "@/components/ConfirmButton";
import { Button, enterDelay } from "@/components/ui";
import { Dropdown } from "@/components/Dropdown";
import { SideDrawer } from "@/components/SideDrawer";

import { InlineLoading } from "@/components/PageSpinner";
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

/**
 * §15 (updated 16 Dec, #321, #193): WON comes straight from Ready to close once the advance is given; there is no
 * PAYMENT stage. The advance goes in the same call (every detail optional; an amount needs its currency), and the
 * expected re-order date is optional. The order record is created. The quote being closed is shown first;
 * afterwards the quote the order was made from (final_quote_version_id), loaded from the backend, with a warning if
 * it isn't the one that was shown.
 */
function WonForm({ deal, onClose }: { deal: DealDetail; onClose: () => void }) {
  const [reorderDate, setReorderDate] = useState("");
  const [advance, setAdvance] = useState({ amount: "", currency: deal.currency, method: "", reference: "", paid_on: "", note: "" });
  const updateAdvance = (patch: Partial<typeof advance>) => setAdvance((current) => ({ ...current, ...patch }));
  const optional = (value: string) => value.trim() || null;
  const hasAdvance = [advance.amount, advance.method, advance.reference, advance.paid_on, advance.note].some((value) => value.trim());
  const { data: quotes } = useQuotes(deal.id);
  const [shownQuoteId, setShownQuoteId] = useState<string | null>(null);
  const [order, setOrder] = useState<{ number: string; final_quote_version_id: string } | null>(null);
  const { data: finalQuote } = useQuoteVersion(order?.final_quote_version_id ?? null);
  // CRM-02: the list may come without lines, so the quote shown is loaded on its own.
  const { data: currentQuote } = useQuoteVersion(quotes?.[0]?.id ?? null);

  if (order) {
    return (
      <div className="animate-enter panel space-y-4 p-5 sm:p-6">
        <p className="text-sm font-bold tracking-wide text-black uppercase">
          Won · order {order.number}
          {finalQuote && ` from quote v${finalQuote.version_no}`}
        </p>
        {order.final_quote_version_id !== shownQuoteId && <p className="text-sm font-medium">The order was made from a different quote than the one shown: these are its values.</p>}
        {finalQuote ? <QuoteValues quote={finalQuote} /> : <InlineLoading />}
        <Button onClick={onClose}>Done</Button>
      </div>
    );
  }

  return (
    <FormCard
      plain
      submitLabel="Mark won"
      canSubmit={!advance.amount || advance.currency.trim().length === 3}
      onCancel={onClose}
      onSubmit={() => {
        setShownQuoteId(currentQuote?.id ?? null);
        const paid = hasAdvance
          ? {
              amount: optional(advance.amount),
              currency: advance.amount ? advance.currency.trim().toUpperCase() : null,
              method: optional(advance.method),
              reference: optional(advance.reference),
              paid_on: optional(advance.paid_on),
              note: optional(advance.note),
            }
          : null;
        void moveDeal(deal, "WON", { won: { expected_reorder_date: reorderDate || null, advance: paid } }).then((result) => {
          const created = result as { number: string; final_quote_version_id: string } | undefined;
          if (created?.final_quote_version_id) setOrder(created);
          else if (result) onClose();
        });
      }}
    >
      {currentQuote ? <QuoteValues quote={currentQuote} /> : <p className="text-sm text-neutral-500">{quotes && !quotes.length ? "This deal has no quote." : "Loading the quote…"}</p>}
      <p className="text-sm font-medium">Advance received (optional)</p>
      {/* Team review (19 Dec): compact, three to a row, so the form fits the side panel without scrolling. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <TextInput label="Amount" type="number" min="0.01" step="any" value={advance.amount} onChange={(event) => updateAdvance({ amount: event.target.value })} />
        <TextInput label="Currency" value={advance.currency} onChange={(event) => updateAdvance({ currency: event.target.value })} maxLength={3} />
        <DateInput label="Paid on" value={advance.paid_on} onChange={(paid_on) => updateAdvance({ paid_on })} />
        <TextInput label="Method" placeholder="Bank transfer" value={advance.method} onChange={(event) => updateAdvance({ method: event.target.value })} maxLength={100} />
        <TextInput label="Reference" className="sm:col-span-2" value={advance.reference} onChange={(event) => updateAdvance({ reference: event.target.value })} maxLength={200} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TextInput label="Payment note" className="sm:col-span-2" value={advance.note} onChange={(event) => updateAdvance({ note: event.target.value })} maxLength={2000} />
        <DateInput label="Expected re-order" value={reorderDate} onChange={setReorderDate} />
      </div>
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

/** Move forward, mark lost (with a reason from the list), or reopen a lost deal. */
export function StageActions({ deal }: { deal: DealDetail }) {
  const { role } = useSession();
  const [mode, setMode] = useState<"IDLE" | "LOST" | "REOPEN" | "WON" | "OFFER" | "MOVE">("IDLE");
  const [lostReason, setLostReason] = useState<LostReason | "">("");
  const [text, setText] = useState("");
  const { data: quotes } = useQuotes(deal.id);
  // Once the customer accepted the newest quote, the next step is Ready to close, never Negotiation.
  // WP-E28 (4 Dec): the deal lists the moves that will work (next_stages); an answer without it falls back to the
  // usual next stage.
  const allowed = Array.isArray(deal.next_stages) ? deal.next_stages : null;
  // Only a forward move gets a button (team review, 19 Dec): the backend may also list a step back (Ready to close →
  // Negotiation), which is not offered.
  const nextStage = allowed ? (allowed.find((stage) => stage !== "LOST" && isForwardMove(deal.stage, stage)) ?? null) : nextStageOf(deal.stage, isAcceptedQuote(quotes?.[0]));
  const canMarkLost = !allowed || allowed.includes("LOST");

  const close = () => {
    setMode("IDLE");
    setLostReason("");
    setText("");
  };

  if (mode === "LOST") {
    return (
      <InlineForm canSubmit={lostReason !== ""} submitLabel="Mark lost" onCancel={close} onSubmit={() => void moveDeal(deal, "LOST", { lost: { reason: lostReason as LostReason, note: text.trim() } }).then(close)}>
        <Dropdown
          autoFocus
          label="Reason"
          value={lostReason}
          options={[{ value: "", label: "Reason" }, ...LOST_REASONS.map((reason) => ({ value: reason.id, label: reason.label }))]}
          onChange={(next) => setLostReason(next as LostReason)}
          className={FIELD}
        />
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

  // Team review (19 Dec): Mark won opens in the side panel (like the Catalog), so the page under it doesn't grow.
  if (mode === "WON") {
    return (
      <SideDrawer title="Mark won" subtitle={deal.number} onClose={close}>
        <WonForm deal={deal} onClose={close} />
      </SideDrawer>
    );
  }
  if (mode === "OFFER") return <SpecialPriceForm deal={deal} onClose={close} />;

  if (deal.stage === "LOST") {
    return can(role, "REOPEN_DEALS") ? <Button onClick={() => setMode("REOPEN")}>Reopen</Button> : null;
  }
  if (isClosedStage(deal.stage)) return null;

  // WON is a human step with its own details, the advance among them (§15; no PAYMENT stage since 16 Dec, #321).
  const needsForm = nextStage === "WON";
  const canMove = nextStage && (!needsForm || can(role, "CONFIRM_PAYMENT"));
  // The real backend leaves WON out of next_stages ("Mark WON" is its own step, POST /won), so Ready to close always
  // offers it here.
  const canWin = deal.stage === "READY_TO_CLOSE" && nextStage !== "WON";
  const canTakeOver = can(role, "TAKE_OVER_DEALS");
  const canHandBack = Boolean(deal.taken_over_by);

  return (
    // Phone and tablet (team review, 22 Dec): a neat grid, two buttons a row at the same width; the next step (first,
    // black) takes the whole first row.
    <div className="flex flex-wrap gap-2 max-lg:grid max-lg:w-full max-lg:grid-cols-2 max-lg:*:w-full max-lg:[&>*:first-child]:col-span-2">
      {/* The next step comes first and is the only black button, so it stands out from the extra actions. */}
      {canWin && <Button onClick={() => setMode("WON")}>Move to Won</Button>}
      {canMove && (
        <Button
          variant={canWin ? "secondary" : undefined}
          onClick={() => {
            if (needsForm) setMode("WON");
            // Moving to Quotation needs no reason: one click moves it.
            else if (nextStage === "QUOTATION") void moveDeal(deal, nextStage);
            else setMode("MOVE");
          }}
        >
          Move to {stageLabel(nextStage)}
        </Button>
      )}
      {/* #215 (16 Dec): two separate buttons, never one that switches meaning (MD and manager, #168) */}
      {canTakeOver && (
        <>
          <ConfirmButton disabled={Boolean(deal.taken_over_by)} title={deal.taken_over_by ? "Already taken over" : undefined} question="Take over this deal?" detail="You answer the buyer from now on, not the salesperson." confirmLabel="Take over" onConfirm={() => void setTakeover(deal, true)}>
            Take over
          </ConfirmButton>
          <ConfirmButton disabled={!canHandBack} title={!deal.taken_over_by ? "Not taken over" : !canHandBack ? "The person who took it over, or the MD, hands it back" : undefined} question="Hand this deal back?" detail="The salesperson answers the buyer again." confirmLabel="Hand back" onConfirm={() => void setTakeover(deal, false)}>
            Hand back
          </ConfirmButton>
        </>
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
  // Picking a name asks first (team review, 18 Dec): the deal moves to that person at once.
  const [picked, setPicked] = useState<Salesperson | null>(null);

  if (!can(role, "REASSIGN_DEALS") || salespeople.length === 0) return owner;
  return (
    <>
      <OwnerMenu ownerName={deal.owner_user_id ? owner : "Unassigned"} ownerId={deal.owner_user_id} salespeople={salespeople} onPick={setPicked} />
      {picked && (
        <ConfirmDialog
          question={`Give this deal to ${picked.full_name}?`}
          detail="They own it from now on and get its tasks."
          confirmLabel="Reassign"
          onCancel={() => setPicked(null)}
          onConfirm={() => {
            void reassignDeal(deal, picked.id, picked.full_name);
            setPicked(null);
          }}
        />
      )}
    </>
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
        // Team review (19 Dec): the name sits exactly like the other cards' values; hover only greys the text (no white
        // pill that grew out of the card's edge and was cut off).
        className={`inline-flex max-w-full cursor-pointer items-center gap-1 outline-none transition-colors hover:text-neutral-600 focus-visible:text-neutral-600 ${position ? "text-neutral-600" : ""}`}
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
                    className="flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-left text-sm outline-none transition-colors hover-white focus-visible:bg-neutral-100"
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
          <p className="mt-0.5 text-lg font-light tracking-tight">{deal.ai_enabled ? "On" : `Paused${deal.ai_paused_reason ? ` · ${pauseReasonLabel(deal.ai_paused_reason)}` : ""}`}</p>
        </div>
      </div>
      {/* Usability review (18 Dec): the buttons sit on their own line under "AI On", so in a narrow card or on a phone
          the text is never squeezed to one letter per line and the buttons never run out of the card. */}
      {canToggle && (
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Every channel at once; one channel at a time is in the Controls panel. #215: two separate buttons. */}
            <div className="flex flex-wrap gap-1.5">
              <ConfirmButton variant="plain" disabled={!deal.ai_enabled} question="Take over all chats?" detail="The AI stops answering this buyer on every channel." confirmLabel="Take over" onConfirm={() => void setAiEnabled(deal, false)} className="press rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200 disabled:opacity-40">
                Take over all chats
              </ConfirmButton>
              <button disabled={deal.ai_enabled} onClick={() => void setAiEnabled(deal, true)} className="press rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-neutral-200 disabled:opacity-40">
                Give all back to AI
              </button>
            </div>
            {/* AiToggleIn.reason: pause for an exception (something unusual) rather than to take over the chat. */}
            {deal.ai_enabled && (
              <ConfirmButton variant="plain" question="Pause the AI for something unusual?" detail="The AI stops answering until someone turns it back on." confirmLabel="Pause AI" onConfirm={() => void setAiEnabled(deal, false, "exception")} className="press rounded-full px-3 py-1 text-[11px] text-neutral-400 hover:bg-white/10 hover:text-white">
                Pause for something unusual
              </ConfirmButton>
            )}
          </div>
      )}
      {deal.ai_summary && (
        <div className="border-t border-white/15 pt-4">
          <p className="text-sm leading-relaxed text-neutral-200 wrap-anywhere">{deal.ai_summary}</p>
          {deal.ai_summary_at && now !== null && <p className="mt-2 text-xs text-neutral-500">{formatRelative(deal.ai_summary_at, now)}</p>}
        </div>
      )}
    </div>
  );
}

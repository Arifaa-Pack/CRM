"use client";

import { useState } from "react";
import { ROLE_LABEL, type Role, can } from "@/config/roles";
import { isClosedStage } from "@/config/stages";
import type { ApiError } from "@/lib/api/client";
import { type Approval, type DealDetail, type QuoteDecision, type QuoteVersion, decideApproval, findOpenApproval, requestQuote, useDecidedApprovals, useInbox, useOpenApprovals, useQuotes } from "@/lib/api/crm";
import { reviseForRequest, revisePrefillOf, useChangeRequests } from "@/lib/api/change-requests";
import { reviseQuote } from "@/lib/api/deal-work";
import { formatCount, formatDate, formatDateTime, formatMoney, formatRelative, humanize } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { ManualQuoteForm } from "@/components/quote/ManualQuoteForm";
import { QuoteCompare } from "@/components/quote/QuoteCompare";
import { QuoteEditForm } from "@/components/quote/QuoteEditForm";
import { Button, DetailList, Section } from "@/components/ui";

type Mode = "VIEW" | "REVISE" | "MANUAL";

/**
 * Approve, ask for a correction or reject, with an optional note. The backend checks MFA and whose deal it is.
 * A quote with no delivery time can't be approved (it stays pending until a revision adds one).
 */
function ApprovalActions({ approval, dealId, hasDelivery }: { approval: { id: string; dueAt: string | null }; dealId: string; hasDelivery: boolean }) {
  const now = useNow();
  const [note, setNote] = useState("");
  const isOverdue = now !== null && approval.dueAt !== null && new Date(approval.dueAt).getTime() < now;

  const decide = (decision: QuoteDecision) => void decideApproval(approval.id, dealId, decision, note.trim()).then(() => setNote(""));

  return (
    <div className="mt-5 space-y-3 border-t border-dashed border-neutral-200 pt-4">
      {approval.dueAt && now !== null && (
        <p className={`text-sm ${isOverdue ? "font-semibold" : "text-neutral-600"}`}>{isOverdue ? `Approval overdue · due ${formatRelative(approval.dueAt, now)}` : `Approve ${formatRelative(approval.dueAt, now)}`}</p>
      )}
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Note (optional)"
        className="h-10 w-full rounded-full border border-neutral-200 bg-white px-4 text-sm transition-[border-color,box-shadow] outline-none hover:border-neutral-400 focus:shadow-md placeholder:text-neutral-400 focus:border-black"
      />
      {!hasDelivery && <p className="text-sm font-medium">Select a delivery date to approve this quotation.</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!hasDelivery} onClick={() => decide("approve")}>
          Approve
        </Button>
        <Button variant="secondary" onClick={() => decide("correct")}>
          Ask for correction
        </Button>
        <Button variant="secondary" onClick={() => decide("reject")}>
          Reject
        </Button>
      </div>
    </div>
  );
}

/**
 * Who the approval waits for and since when (open), or who decided, when and why (decided). The approvals lists are
 * for the manager and MD; a salesperson sees their own open approval through the inbox.
 */
function ApprovalStatus({ versionId, canList, approvals }: { versionId: string; canList: boolean; approvals: Approval[] | undefined }) {
  const { data: decided } = useDecidedApprovals(canList);
  const { nameOf } = useStaffNames();
  const open = approvals?.find((approval) => approval.quote_version_id === versionId);
  const last = decided?.find((approval) => approval.quote_version_id === versionId);
  if (!open && !last) return null;
  return (
    <div className="mt-4 space-y-1 text-xs text-neutral-500">
      {open && (
        <p>
          Waiting for {open.assigned_user_id ? `${nameOf(open.assigned_user_id)} (${ROLE_LABEL[open.required_role as Role] ?? humanize(open.required_role)})` : ROLE_LABEL[open.required_role as Role] ?? humanize(open.required_role)}
          {" · sent "}
          {formatDateTime(open.submitted_at)} · {humanize(open.kind)}
        </p>
      )}
      {last && (
        <p>
          {humanize(last.status)} by {nameOf(last.decided_by ?? last.approver_user_id ?? null)}
          {last.decided_at && ` · ${formatDateTime(last.decided_at)}`}
          {last.decision_note && ` · “${last.decision_note}”`}
        </p>
      )}
    </div>
  );
}

function QuoteLines({ quote }: { quote: QuoteVersion }) {
  if (quote.lines.length === 0) return null;
  return (
    <div className="mb-5">
      {/* On a phone each line is a small block (item, then qty × unit price = total), not a table to scroll sideways. */}
      <ul className="divide-y divide-dashed divide-neutral-200 sm:hidden">
        {quote.lines.map((line) => (
          <li key={line.line_no} className="py-2.5 text-sm">
            <p>{line.description}</p>
            <p className="mt-0.5 flex justify-between gap-3 text-neutral-500 tabular-nums">
              <span>
                {formatCount(line.quantity)} {line.unit} × {formatMoney(line.unit_price, quote.currency)}
              </span>
              <span className="font-medium text-black">{formatMoney(line.line_total, quote.currency)}</span>
            </p>
          </li>
        ))}
      </ul>
      <table className="hidden w-full text-sm sm:table">
        <thead>
          <tr className="text-left text-xs text-neutral-500">
            <th className="py-2 pr-3 font-medium">Item</th>
            <th className="py-2 pr-3 text-right font-medium">Qty</th>
            <th className="py-2 pr-3 text-right font-medium">Unit price</th>
            <th className="py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-dashed divide-neutral-200">
          {quote.lines.map((line) => (
            <tr key={line.line_no}>
              <td className="py-2.5 pr-3">{line.description}</td>
              <td className="py-2.5 pr-3 text-right tabular-nums">
                {formatCount(line.quantity)} {line.unit}
              </td>
              <td className="py-2.5 pr-3 text-right tabular-nums">{formatMoney(line.unit_price, quote.currency)}</td>
              <td className="py-2.5 text-right font-medium tabular-nums">{formatMoney(line.line_total, quote.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A quote's items and totals: what the customer agreed to (shown when the deal is closed). */
export function QuoteValues({ quote }: { quote: QuoteVersion }) {
  return (
    <>
      <QuoteLines quote={quote} />
      <DetailList
        items={[
          ["Quote", `Version ${quote.version_no}`],
          ["Subtotal", formatMoney(quote.subtotal, quote.currency)],
          ["VAT", `${formatMoney(quote.vat_amount, quote.currency)} · ${Number(quote.vat_rate)}%`],
          ["Total", <span key="total" className="font-semibold">{formatMoney(quote.total, quote.currency)}</span>],
          ["Total in AED", quote.currency !== "AED" && formatMoney(quote.total_aed)],
        ]}
      />
    </>
  );
}

/**
 * Why "Request quote" was refused, kept on screen: the backend's message (CRM_API.md §6: "show detail"), its reason
 * code, and the deal's missing fields when there are any (the usual cause: the requirement isn't complete yet).
 */
function QuoteRequestError({ error, missingFields, onClose }: { error: ApiError; missingFields: string[]; onClose: () => void }) {
  return (
    <div role="alert" className="animate-enter mt-4 space-y-2 rounded-2xl border border-black p-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">The quote couldn&apos;t be built</p>
        <button onClick={onClose} aria-label="Close" className="press -mt-1 rounded-full px-2 py-1 text-xs text-neutral-500 hover:bg-black/5 hover:text-black">
          Close
        </button>
      </div>
      <p>{error.message}</p>
      {missingFields.length > 0 && <p className="text-neutral-600">Missing on this deal: {missingFields.map(humanize).join(", ")}. Add them (or ask the buyer), then request again, or use Manual quote.</p>}
      <p className="text-xs text-neutral-400">
        {error.status ? `Error ${error.status}` : "No answer from the server"}
        {error.reason && ` · ${error.reason}`}
      </p>
    </div>
  );
}

/** The newest quote version (the backend builds every price) and the earlier versions under it. */
export function QuotePanel({ deal }: { deal: DealDetail }) {
  const { user, role } = useSession();
  const { data: quotes } = useQuotes(deal.id);
  const { data: approvals } = useOpenApprovals(can(role, "LIST_APPROVALS"));
  const { data: inbox } = useInbox();
  const [mode, setMode] = useState<Mode>("VIEW");
  const [compareId, setCompareId] = useState<string | null>(null);
  // With an open request, Revise answers it (so approving the revision closes the request); with several, pick one.
  const { data: openRequests } = useChangeRequests("open", deal.id);
  const [answeredRequestId, setAnsweredRequestId] = useState<string | null>(null);
  const answeredRequest = openRequests?.find((request) => request.id === answeredRequestId) ?? openRequests?.[0];
  const canQuote = !isClosedStage(deal.stage);
  const requirement = deal.requirements[0];
  // A refused "Request quote" stays on screen (with the backend's reason) until it is closed or retried.
  const [quoteError, setQuoteError] = useState<ApiError | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const askForQuote = async () => {
    setQuoteError(null);
    setIsRequesting(true);
    const { error } = await requestQuote(deal.id);
    setIsRequesting(false);
    setQuoteError(error ?? null);
  };
  const manualForm = (
    <ManualQuoteForm
      dealId={deal.id}
      currency={deal.currency}
      firstLine={requirement ? { description: requirement.product_text ?? "", quantity: requirement.quantity ?? "" } : undefined}
      onClose={() => setMode("VIEW")}
    />
  );

  if (!quotes) {
    return (
      <Section title="Quote">
        <div className="h-24 animate-pulse rounded-2xl bg-neutral-100" />
      </Section>
    );
  }

  const [currentQuote, ...olderQuotes] = quotes;
  if (!currentQuote) {
    return (
      <Section title="Quote">
        {mode === "MANUAL" ? (
          manualForm
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-neutral-500">No quote yet.</p>
            {canQuote && (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setMode("MANUAL")}>
                  Manual quote
                </Button>
                <Button disabled={isRequesting} onClick={() => void askForQuote()}>
                  {isRequesting ? "Requesting…" : "Request quote"}
                </Button>
              </div>
            )}
          </div>
        )}
        {quoteError && mode !== "MANUAL" && <QuoteRequestError error={quoteError} missingFields={deal.missing_fields} onClose={() => setQuoteError(null)} />}
      </Section>
    );
  }

  const openApproval = can(role, "APPROVE_QUOTES") ? findOpenApproval(currentQuote, deal.id, approvals, inbox, { userId: user?.id, role, canListApprovals: can(role, "LIST_APPROVALS") }) : null;
  const comparedQuote = olderQuotes.find((quote) => quote.id === compareId);

  return (
    <Section title="Quote">
      <div className="mb-5 flex items-center justify-between gap-3">
        <p className="text-sm font-medium">
          Version {currentQuote.version_no} <span className="text-neutral-400">· {humanize(currentQuote.kind)}</span>
        </p>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${openApproval ? "bg-black text-white" : "bg-neutral-100"}`}>{humanize(currentQuote.status)}</span>
      </div>

      <QuoteLines quote={currentQuote} />

      <DetailList
        items={[
          ["Subtotal", formatMoney(currentQuote.subtotal, currentQuote.currency)],
          ["VAT", `${formatMoney(currentQuote.vat_amount, currentQuote.currency)} · ${Number(currentQuote.vat_rate)}%`],
          ["Total", <span key="total" className="font-semibold">{formatMoney(currentQuote.total, currentQuote.currency)}</span>],
          ["Total in AED", currentQuote.currency !== "AED" && formatMoney(currentQuote.total_aed)],
          ["Exchange rate", currentQuote.fx_rate && `1 ${currentQuote.currency} = ${currentQuote.fx_rate} AED${currentQuote.fx_rate_date ? ` · ${formatDate(currentQuote.fx_rate_date)}` : ""}`],
          ["Incoterm", currentQuote.incoterm],
          ["Valid until", currentQuote.valid_until && `${formatDate(currentQuote.valid_until)} · ${currentQuote.validity_days} days`],
          ["Delivery", [currentQuote.delivery_time_text, currentQuote.delivery_place].filter(Boolean).join(" · ")],
          ["Payment terms", currentQuote.payment_terms_text],
          ["Quote PDF", currentQuote.pdf_s3_key ? "Ready (sent by the backend)" : "Not made yet"],
          ["Concessions used", String(deal.concessions_used)],
        ]}
      />

      {currentQuote.cover_note && <p className="mt-4 rounded-2xl bg-black/[0.03] px-4 py-3 text-sm">“{currentQuote.cover_note}”</p>}
      {currentQuote.clauses.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-xs text-neutral-500">Clauses</p>
          <ol className="list-decimal space-y-0.5 pl-5 text-sm text-neutral-700">
            {currentQuote.clauses.map((clause) => (
              <li key={clause}>{clause}</li>
            ))}
          </ol>
        </div>
      )}

      {(currentQuote.approver_summary || currentQuote.change_summary) && (
        <p className="mt-4 text-sm text-neutral-600">{currentQuote.change_summary ?? currentQuote.approver_summary}</p>
      )}
      <ApprovalStatus versionId={currentQuote.id} canList={can(role, "LIST_APPROVALS")} approvals={approvals} />

      {openApproval && mode === "VIEW" && <ApprovalActions approval={openApproval} dealId={deal.id} hasDelivery={Boolean(currentQuote.delivery_time_text?.trim())} />}

      {canQuote && mode === "VIEW" && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setMode("REVISE")}>
            Revise
          </Button>
          <Button variant="secondary" onClick={() => setMode("MANUAL")}>
            Manual quote
          </Button>
        </div>
      )}
      {mode === "REVISE" && (
        <div className="mt-5 space-y-3">
          {openRequests && openRequests.length > 1 && (
            <label className="block text-sm">
              <span className="mb-1.5 block px-1 text-xs text-neutral-500">Which request does this revision answer?</span>
              <select value={answeredRequest?.id ?? ""} onChange={(event) => setAnsweredRequestId(event.target.value)} className="glass h-10 w-full rounded-full px-4 text-sm shadow-sm outline-none">
                {openRequests.map((request) => (
                  <option key={request.id} value={request.id}>
                    {humanize(request.type)}: “{request.buyer_text_en ?? request.buyer_text}”
                  </option>
                ))}
              </select>
            </label>
          )}
          {openRequests?.length === 1 && answeredRequest && <p className="px-1 text-xs text-neutral-500">This revision answers the open request ({humanize(answeredRequest.type).toLowerCase()}): approving it closes the request.</p>}
          {/* Keyed by the request it answers: picking another request starts the form from that request's values. */}
          <QuoteEditForm
            key={answeredRequest?.id ?? "none"}
            version={currentQuote}
            title={`Revise version ${currentQuote.version_no}`}
            prefill={revisePrefillOf(answeredRequest)}
            onSubmit={(edits) => (answeredRequest ? reviseForRequest(answeredRequest, edits) : reviseQuote(deal.id, edits))}
            onCancel={() => setMode("VIEW")}
          />
        </div>
      )}
      {mode === "MANUAL" && <div className="mt-5">{manualForm}</div>}

      {olderQuotes.length > 0 && (
        <ul className="mt-5 space-y-1 border-t border-dashed border-neutral-200 pt-4 text-xs text-neutral-500">
          {olderQuotes.map((quote) => (
            <li key={quote.id}>
              <button
                onClick={() => setCompareId(compareId === quote.id ? null : quote.id)}
                aria-pressed={compareId === quote.id}
                className={`-mx-2 flex w-[calc(100%+1rem)] justify-between rounded-full px-2 py-1 text-left transition-colors hover:bg-black/[0.04] hover:text-black ${compareId === quote.id ? "bg-black/[0.06] text-black" : ""}`}
              >
                <span>
                  v{quote.version_no} · {formatMoney(quote.total, quote.currency)}
                </span>
                <span>{humanize(quote.status)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {comparedQuote && <QuoteCompare older={comparedQuote} newer={currentQuote} onClose={() => setCompareId(null)} />}
    </Section>
  );
}

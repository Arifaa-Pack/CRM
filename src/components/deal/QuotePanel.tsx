"use client";

import { Download, FileText, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ROLE_LABEL, type Role, can } from "@/config/roles";
import { isClosedStage } from "@/config/stages";
import { type ApiError, hasMfaSession } from "@/lib/api/client";
import { type Approval, type DealDetail, type QuoteDecision, type QuoteVersion, decideApproval, findOpenApproval, requestQuote, useDecidedApprovals, useInbox, useOpenApprovals, useQuotes } from "@/lib/api/crm";
import { reviseForRequest, revisePrefillOf, useChangeRequests } from "@/lib/api/change-requests";
import { downloadQuotePdf, isSentQuote, openQuotePdf, reviseQuote, useQuoteVersion, useQuoteVersions } from "@/lib/api/deal-work";
import { fieldLabel, formatDate, formatDateTime, formatMoney, formatRelative, humanize } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { ManualQuoteForm } from "@/components/quote/ManualQuoteForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DEAL_FORM_OPENED, LineFixer } from "@/components/deal/DealLines";
import { lineProblemOf } from "@/lib/api/deal-lines";
import { QuoteCompare } from "@/components/quote/QuoteCompare";
import { QuoteEditForm } from "@/components/quote/QuoteEditForm";
import { FinalQuoteForm } from "@/components/quote/FinalQuoteForm";
import { decisionText, sentText } from "@/components/quote/quoteStatus";
import { QuoteLines } from "@/components/quote/QuoteLines";
import { Button, CAPS_LABEL, Section } from "@/components/ui";
import { Dropdown } from "@/components/Dropdown";
import { QuoteCosts } from "@/components/quote/QuoteCosts";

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
  // CRM-11: an email-code sign-in can't decide (the backend answers 403), so say how before the click.
  const hasMfa = hasMfaSession();

  return (
    <div className="mt-5 space-y-3 border-t border-dashed border-neutral-200 pt-4">
      {approval.dueAt && now !== null && (
        <p className={`text-sm ${isOverdue ? "font-semibold" : "text-neutral-600"}`}>{isOverdue ? `Approval overdue · due ${formatRelative(approval.dueAt, now)}` : `Approve ${formatRelative(approval.dueAt, now)}`}</p>
      )}
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Note (needed to ask for a correction or to reject)"
        className="h-10 w-full rounded-full border border-neutral-200 bg-white px-4 text-sm transition-[border-color,box-shadow] outline-none hover:border-neutral-400 focus:shadow-md placeholder:text-neutral-400 focus:border-black"
      />
      {!hasDelivery && <p className="text-sm font-medium">Select a delivery date to approve this quotation.</p>}
      {!hasMfa && (
        <p className="text-sm font-medium">
          This sign-in can&apos;t approve: sign in again with the authenticator app or the emailed code.{" "}
          <Link href="/account" className="underline underline-offset-4 hover:no-underline">
            Account
          </Link>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!hasDelivery || !hasMfa} onClick={() => decide("approve")}>
          Approve
        </Button>
        {/* the backend refuses a correction or a rejection without a note for the team */}
        <Button variant="secondary" disabled={!hasMfa || !note.trim()} title={note.trim() ? undefined : "Write a note for the team first"} onClick={() => decide("correct")}>
          Ask for correction
        </Button>
        <ConfirmButton disabled={!hasMfa || !note.trim()} title={note.trim() ? undefined : "Write a note for the team first"} question="Reject this quote?" detail="The team gets your note and makes a new one." confirmLabel="Reject" onConfirm={() => decide("reject")}>
          Reject
        </ConfirmButton>
      </div>
    </div>
  );
}

/**
 * Who the approval waits for and since when (open), or who decided, when and why (decided). The approvals lists are
 * for the manager and MD; a salesperson sees their own open approval through the inbox.
 */
function ApprovalStatus({ version, canList, approvals }: { version: QuoteVersion; canList: boolean; approvals: Approval[] | undefined }) {
  const { data: decided } = useDecidedApprovals(canList);
  const { nameOf } = useStaffNames();
  const open = approvals?.find((approval) => approval.quote_version_id === version.id);
  const last = decided?.find((approval) => approval.quote_version_id === version.id);
  // #218 / #214 (16 Dec): the version carries its own approval with the approver's name, for every role
  const decision = decisionText(version);
  const sent = sentText(version);
  const waitingFor = (approval: Approval) => {
    const role = ROLE_LABEL[approval.required_role as Role] ?? humanize(approval.required_role);
    const person = approval.assigned_user_name ?? (approval.assigned_user_id ? nameOf(approval.assigned_user_id) : null);
    return person ? `${person} (${role})` : role;
  };
  if (!open && !last && !decision && !sent) return null;
  return (
    <div className="mt-4 space-y-1 text-xs text-neutral-500">
      {open && (
        <p>
          Waiting for {waitingFor(open)}
          {" · sent "}
          {formatDateTime(open.submitted_at)} · {approvalKindLabel(open.kind)}
        </p>
      )}
      {decision ? (
        <p>{decision}</p>
      ) : (
        last && (
          <p>
            {humanize(last.status)} by {last.decided_by_name ?? nameOf(last.decided_by ?? last.approver_user_id ?? null)}
            {last.decided_at && ` · ${formatDateTime(last.decided_at)}`}
            {last.decision_note && ` · “${last.decision_note}”`}
          </p>
        )
      )}
      {sent && <p>{sent}</p>}
    </div>
  );
}

/** A quote's items and totals: what the customer agreed to (shown when the deal is closed). */
export function QuoteValues({ quote }: { quote: QuoteVersion }) {
  return (
    <>
      <QuoteLines
        quote={quote}
        facts={[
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
const APPROVAL_KIND: Record<string, string> = { quote: "Quote approval", final: "Final quote approval", final_quote: "Final quote approval", special_price: "Special price approval", manual: "Manual quote approval", manual_quote: "Manual quote approval", below_minimum: "Below minimum price" };
/** What the approval is for, in words (team review, 18 Dec). */
const approvalKindLabel = (kind: string) => APPROVAL_KIND[kind] ?? `${humanize(kind)} approval`;

function QuoteRequestError({ error, missingFields, onClose, onManual }: { error: ApiError; missingFields: string[]; onClose: () => void; onManual: () => void }) {
  return (
    <div role="alert" className="animate-enter mt-4 space-y-2 rounded-2xl border border-black p-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">The quote couldn&apos;t be built</p>
        <button onClick={onClose} aria-label="Close" className="press -mt-1 rounded-full px-2 py-1 text-xs text-neutral-500 hover-white hover:text-black">
          Close
        </button>
      </div>
      <p>{error.message}</p>
      {missingFields.length > 0 && <p className="text-neutral-600">Missing on this deal: {missingFields.map(fieldLabel).join(", ")}. Add them (or ask the buyer), then request again, or use Manual quote.</p>}
      {/* Team review (18 Dec): no "Error 422 · line_not_matched" codes for the user. */}
      {!error.status && <p className="text-xs text-neutral-400">No answer from the server</p>}
      {/* #206 (16 Dec): a quote the backend cannot build is made by hand (POST /quotes/manual) */}
      {error.status === 422 && (
        <Button variant="secondary" onClick={onManual}>
          Quote by hand
        </Button>
      )}
    </div>
  );
}

const COMPARE_ALL = "all";

/** One version opened from the versions list: its items and totals, who approved and sent it, and its PDF. */
function VersionView({ quote, isCurrent, onClose }: { quote: QuoteVersion; isCurrent: boolean; onClose: () => void }) {
  const isLoading = quote.lines.length === 0;
  return (
    <div className="animate-enter rounded-3xl border border-neutral-200 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          Version {quote.version_no} <span className="font-bold text-black">· {isCurrent ? "Current" : humanize(quote.status)}</span>
        </p>
        <div className="flex items-center gap-2">
          {quote.pdf_s3_key && (
            <Button variant="secondary" className="h-8 px-3.5 text-xs" onClick={() => void openQuotePdf(quote.id)}>
              <FileText className="size-3.5" /> Open PDF
            </Button>
          )}
          <button type="button" onClick={onClose} aria-label="Close this version" className="press grid size-8 place-items-center rounded-full hover-white">
            <X className="size-4" />
          </button>
        </div>
      </div>
      {isLoading ? <div className="h-16 animate-pulse rounded-2xl bg-neutral-100" /> : <QuoteValues quote={quote} />}
      {(decisionText(quote) || sentText(quote)) && <p className="text-xs text-neutral-500">{[decisionText(quote), sentText(quote)].filter(Boolean).join(" · ")}</p>}
    </div>
  );
}


const withLines = <T extends QuoteVersion | undefined>(listed: T, loaded: QuoteVersion | undefined): T =>
  listed && loaded?.id === listed.id && listed.lines.length === 0 ? { ...listed, lines: loaded.lines } : listed;

/** The newest quote version (the backend builds every price) and the earlier versions under it. */
export function QuotePanel({ deal }: { deal: DealDetail }) {
  const { role } = useSession();
  const { data: quotes } = useQuotes(deal.id);
  const [compareId, setCompareId] = useState<string | null>(null);
  // CRM-02: the list may come without lines; each shown version is loaded on its own (GET /v1/quote-versions/{id}).
  const { data: loadedCurrent } = useQuoteVersion(quotes?.[0]?.id ?? null);
  // Team review (19 Dec): any version picked from the list opens in full under the buttons.
  const [viewId, setViewIdOnly] = useState<string | null>(null);
  const { data: loadedViewed } = useQuoteVersion(viewId);
  const setViewId = (id: string | null) => {
    if (id) setCompareId(null);
    setViewIdOnly(id);
  };
  // "Compare all versions" loads every version with its lines, oldest first.
  const { data: allVersions } = useQuoteVersions(compareId === COMPARE_ALL && quotes ? quotes.map((quote) => quote.id).reverse() : []);
  const { data: approvals } = useOpenApprovals(can(role, "LIST_APPROVALS"));
  const { data: inbox } = useInbox();
  const [mode, setModeOnly] = useState<Mode>("VIEW");
  // Team review (19 Dec): opening a form (revise, manual quote, a product's add or edit) closes the comparison.
  const setMode = (next: Mode) => {
    if (next !== "VIEW") {
      setCompareId(null);
      setViewIdOnly(null);
    }
    setModeOnly(next);
  };
  useEffect(() => {
    const close = () => (setCompareId(null), setViewIdOnly(null));
    window.addEventListener(DEAL_FORM_OPENED, close);
    return () => window.removeEventListener(DEAL_FORM_OPENED, close);
  }, []);
  // With an open request, Revise answers it (so approving the revision closes the request); with several, pick one.
  const { data: openRequests } = useChangeRequests("open", deal.id);
  const [answeredRequestId, setAnsweredRequestId] = useState<string | null>(null);
  const answeredRequest = openRequests?.find((request) => request.id === answeredRequestId) ?? openRequests?.[0];
  const canQuote = !isClosedStage(deal.stage);
  // A refused "Request quote" stays on screen (with the backend's reason) until it is closed or retried.
  const [quoteError, setQuoteError] = useState<ApiError | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const lineProblem = lineProblemOf(quoteError);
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
      // 4 Dec (§1.1): every product line of the deal, not only the first.
      initialLines={deal.requirements.map((line) => ({ description: line.product_text ?? "", quantity: line.quantity ?? "" }))}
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

  const [listedQuote, ...olderQuotes] = quotes;
  // A version's lines never change, its status does: lines from the loaded version, the rest from the fresh list.
  const currentQuote = withLines(listedQuote, loadedCurrent);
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
        {quoteError &&
          mode !== "MANUAL" &&
          // §1.2: a line that needs its exact catalogue item (or a quantity) is fixed here, then the quote is asked again.
          (lineProblem ? (
            <div className="mt-4">
              <LineFixer deal={deal} problem={lineProblem} onFixed={() => void askForQuote()} onClose={() => setQuoteError(null)} />
            </div>
          ) : (
            <QuoteRequestError error={quoteError} missingFields={deal.missing_fields} onClose={() => setQuoteError(null)} onManual={() => { setQuoteError(null); setMode("MANUAL"); }} />
          ))}
      </Section>
    );
  }

  // Never show (or revise) a quote without its lines while the full version is still loading.
  const isLoadingLines = currentQuote.lines.length === 0 && loadedCurrent?.id !== currentQuote.id;
  const openApproval = findOpenApproval(currentQuote, deal.id, approvals, inbox);
  const viewedQuote = withLines(quotes.find((quote) => quote.id === viewId), loadedViewed);
  // #138: after a quote was sent, in Quotation or Negotiation, and not a final quote already.
  const canMakeFinal = can(role, "MAKE_FINAL_QUOTE") && (deal.stage === "QUOTATION" || deal.stage === "NEGOTIATION") && isSentQuote(currentQuote) && currentQuote.kind !== "final";

  return (
    <Section title="Quote">
      {/* Team review (19 Dec): the earlier versions and Compare all at the top right, beside the version shown; a version
          picked from the list, or the comparison, opens right under this line. */}
      <div className="mb-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            Version {currentQuote.version_no}
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${openApproval ? "bg-black text-white" : "bg-neutral-100"}`}>{humanize(currentQuote.status)}</span>
          </p>
          {olderQuotes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Dropdown
                label="Earlier versions"
                value={viewId ?? ""}
                options={[{ value: "", label: `Earlier versions (${olderQuotes.length})` }, ...olderQuotes.map((quote) => ({ value: quote.id, label: `Version ${quote.version_no} · ${formatMoney(quote.total, quote.currency)} · ${humanize(quote.status)}` }))]}
                onChange={(id) => setViewId(id || null)}
                className={`glass h-9 rounded-full px-4 text-xs font-semibold shadow-sm outline-none hover-white ${viewId ? "text-black" : "text-neutral-600"}`}
              />
              <Button variant="secondary" className="h-9 px-4 text-xs" aria-pressed={compareId === COMPARE_ALL} onClick={() => (setViewIdOnly(null), setCompareId(compareId === COMPARE_ALL ? null : COMPARE_ALL))}>
                {compareId === COMPARE_ALL ? "Close comparison" : `Compare all ${olderQuotes.length + 1} versions`}
              </Button>
            </div>
          )}
        </div>
        {viewedQuote && <VersionView quote={viewedQuote} isCurrent={false} onClose={() => setViewIdOnly(null)} />}
        {compareId === COMPARE_ALL && (allVersions ? <QuoteCompare versions={allVersions} onClose={() => setCompareId(null)} /> : <div className="h-24 animate-pulse rounded-3xl bg-neutral-100" />)}
      </div>

      {/* Usability review (18 Dec): the items, totals and terms in one table, and the card grows to fit it. */}
      {isLoadingLines && <div className="mb-5 h-16 animate-pulse rounded-2xl bg-neutral-100" />}
      <QuoteLines
        quote={isLoadingLines ? { ...currentQuote, lines: [] } : currentQuote}
        facts={[
          ["Subtotal", formatMoney(currentQuote.subtotal, currentQuote.currency)],
          ["VAT", `${formatMoney(currentQuote.vat_amount, currentQuote.currency)} · ${Number(currentQuote.vat_rate)}%`],
          ["Total", <span key="total" className="font-semibold">{formatMoney(currentQuote.total, currentQuote.currency)}</span>],
          ["Total in AED", currentQuote.currency !== "AED" && formatMoney(currentQuote.total_aed)],
          ["Exchange rate", currentQuote.fx_rate && `1 ${currentQuote.currency} = ${currentQuote.fx_rate} AED${currentQuote.fx_rate_date ? ` · ${formatDate(currentQuote.fx_rate_date)}` : ""}`],
          ["Incoterm", currentQuote.incoterm],
          ["Valid until", currentQuote.valid_until && `${formatDate(currentQuote.valid_until)} · ${currentQuote.validity_days} days`],
          ["Delivery", [currentQuote.delivery_time_text, currentQuote.delivery_place].filter(Boolean).join(" · ")],
          [
            "Quote PDF",
            currentQuote.pdf_s3_key ? (
              // Usability review (18 Dec): two real buttons, not underlined text.
              // Real data (19 Dec): both buttons stay on one line.
              <span key="pdf" className="inline-flex flex-nowrap justify-end gap-2 whitespace-nowrap">
                <Button variant="secondary" className="h-9 px-4" onClick={() => void openQuotePdf(currentQuote.id)}>
                  <FileText className="size-4" /> Open PDF
                </Button>
                <Button variant="secondary" className="h-9 px-4" onClick={() => void downloadQuotePdf(currentQuote.id, `Quote ${currentQuote.version_no}`)}>
                  <Download className="size-4" /> Download PDF
                </Button>
              </span>
            ) : (
              "Made when the quote is approved and sent"
            ),
          ],
        ]}
      />

      {role === "md" && <QuoteCosts versionId={currentQuote.id} />}

      {currentQuote.cover_note && <p className="mt-4 rounded-2xl bg-black/[0.03] px-4 py-3 text-sm">“{currentQuote.cover_note}”</p>}
      {currentQuote.clauses.length > 0 && (
        // Team review (21 Dec): the same bold heading as Cost and margin, the clauses in dark text on a light panel.
        <div className="mt-5 space-y-2">
          <p className={`px-1 ${CAPS_LABEL}`}>Clauses</p>
          <ol className="list-decimal space-y-1.5 rounded-2xl bg-black/[0.03] py-3 pr-4 pl-9 text-sm leading-relaxed text-neutral-800 marker:font-semibold marker:text-black">
            {currentQuote.clauses.map((clause) => (
              <li key={clause}>{clause}</li>
            ))}
          </ol>
        </div>
      )}

      {(currentQuote.approver_summary || currentQuote.change_summary) && (
        <p className="mt-4 text-sm text-neutral-600">{currentQuote.change_summary ?? currentQuote.approver_summary}</p>
      )}
      <ApprovalStatus version={currentQuote} canList={can(role, "LIST_APPROVALS")} approvals={approvals} />

      {openApproval && mode === "VIEW" && <ApprovalActions approval={openApproval} dealId={deal.id} hasDelivery={Boolean(currentQuote.delivery_time_text?.trim())} />}

      {canQuote && mode === "VIEW" && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" disabled={isLoadingLines} onClick={() => setMode("REVISE")}>
            Revise
          </Button>
          <Button variant="secondary" onClick={() => setMode("MANUAL")}>
            Manual quote
          </Button>
          {canMakeFinal && <FinalQuoteForm key={currentQuote.id} dealId={deal.id} />}
        </div>
      )}
      {mode === "REVISE" && (
        <div className="mt-5 space-y-3">
          {openRequests && openRequests.length > 1 && (
            <label className="block text-sm">
              <span className="mb-1.5 block px-1 text-xs text-neutral-500">Which request does this revision answer?</span>
              <Dropdown
                label="Change request this quote answers"
                value={answeredRequest?.id ?? ""}
                options={openRequests.map((request) => ({ value: request.id, label: `${humanize(request.type)}: “${request.buyer_text_en ?? request.buyer_text}”` }))}
                onChange={setAnsweredRequestId}
                className="glass h-10 w-full rounded-full px-4 text-sm shadow-sm outline-none"
              />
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

    </Section>
  );
}

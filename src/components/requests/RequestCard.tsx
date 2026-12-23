"use client";

import { ArrowRight, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { type ChangeRequest, declineRequest, requestedChangesOf, resolveRequest, reviseForRequest, revisePrefillOf, startRequest } from "@/lib/api/change-requests";
import { type QuoteVersion, useQuotes } from "@/lib/api/crm";
import { useQuoteVersion } from "@/lib/api/deal-work";
import { fieldLabel, formatCount, formatDateTime, formatMoney, formatRelative, humanize, isInternalField, valueText } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { FormCard, TextArea } from "@/components/forms";
import { QuoteEditForm } from "@/components/quote/QuoteEditForm";
import { Button, DetailList, enterDelay } from "@/components/ui";

type QuoteLine = QuoteVersion["lines"][number];

const CLOSED_STATUSES = ["resolved", "declined", "closed"];
/** A revision the backend accepts for Resolve ("an approved and sent version of this deal"). */
const LIVE_STATUSES = ["approved", "sent"];
const WAITING_STATUS = "pending_approval";

/** One requested change as "field: current → requested". The backend sends each as a small object. */
function describeField(field: Record<string, unknown>): { label: string; change: string } {
  const label = String(field.field ?? field.name ?? field.label ?? "Change");
  const current = field.current ?? field.from ?? field.old;
  const requested = field.requested ?? field.to ?? field.new;
  // Team review (18 Dec): field names in words, never raw keys; ids are left out.
  if (current !== undefined || requested !== undefined) return { label: fieldLabel(label), change: `${valueText(current ?? "—")} → ${valueText(requested ?? "—")}` };
  const rest = Object.entries(field).filter(([key]) => !["field", "name", "label"].includes(key) && !isInternalField(key));
  return { label: fieldLabel(label), change: rest.map(([key, value]) => `${fieldLabel(key)}: ${valueText(value)}`).join(" · ") };
}

/**
 * Issue 4: what a resolved request ended with, from the quote version that resolved it (resolved_version_id):
 * quantity, unit price, total, delivery, the version (linked to the deal) and when it closed (closed_at, once sent).
 */
function RequestResult({ request }: { request: ChangeRequest }) {
  const { data: version } = useQuoteVersion(request.resolved_version_id);
  if (!version) return <div className="h-24 animate-pulse rounded-2xl bg-neutral-100" />;
  const perLine = (value: (line: QuoteLine) => string) => version.lines.map(value).join(" · ");
  return (
    <div className="rounded-2xl border border-neutral-200 p-4">
      <p className="mb-3 text-xs font-semibold tracking-wide text-neutral-500 uppercase">Result</p>
      <DetailList
        items={[
          ["Quantity", perLine((line) => `${formatCount(line.quantity)} ${line.unit}`)],
          ["Unit price", perLine((line) => formatMoney(line.unit_price, version.currency))],
          ["Total", formatMoney(version.total, version.currency)],
          ["Delivery", [version.delivery_time_text, version.delivery_place].filter(Boolean).join(" · ")],
          [
            "Quote",
            <Link key="quote" href={`/deals/${request.deal_id}`} className="underline hover:no-underline">
              Version {version.version_no}
            </Link>,
          ],
          ["Closed on", request.closed_at && formatDateTime(request.closed_at)],
        ]}
      />
    </div>
  );
}

type Mode = "VIEW" | "REVISE" | "DECLINE";

/** The §13.2 card: the buyer's words, what changes, and the actions (revise, decline, resolve). */
/**
 * inDrawer (team review, 19 Dec): inside the Requests side panel, laid out like the Catalog's panel: no card around it,
 * no repeated title (the panel shows the type and the buyer), just the status line, the buyer's words, the changes and
 * the buttons.
 */
export function RequestCard({ request, dealNumber, buyerName, index = 0, isPage = false, inDrawer = false }: { request: ChangeRequest; dealNumber?: string; buyerName?: string; index?: number; isPage?: boolean; inDrawer?: boolean }) {
  const { nameOf } = useStaffNames();
  const now = useNow();
  const [mode, setMode] = useState<Mode>("VIEW");
  const [reason, setReason] = useState("");
  const { data: quoteVersion } = useQuoteVersion(mode === "REVISE" ? request.quote_version_id : null);
  const { data: quotes } = useQuotes(request.deal_id);

  const isOpen = !CLOSED_STATUSES.includes(request.status);
  // The revision answering this request: a version newer than the one the buyer asked about. Approving a revision
  // made from this card closes the request by itself; Resolve is only the backup for an approved one that didn't.
  const askedAbout = quotes?.find((quote) => quote.id === request.quote_version_id);
  const newest = quotes?.[0];
  const revision = askedAbout && newest && newest.version_no > askedAbout.version_no ? newest : null;
  const canResolve = revision !== null && LIVE_STATUSES.includes(revision.status);
  const isWaitingForApproval = revision?.status === WAITING_STATUS;
  const hasResult = request.status === "resolved" && request.resolved_version_id !== null;
  const requestedQuantity = requestedChangesOf(request).quantity;
  // The quantity has its own row above; the other asked changes stay as "field: current → requested".
  const otherFields = requestedQuantity ? request.fields.filter((field) => !/quantity|qty/i.test(String(field.field ?? field.name ?? ""))) : request.fields;
  // The time limit the backend sends with every request (§13), shown like the Inbox: "Due in 3h" / "2h overdue".
  const isOverdue = isOpen && now !== null && request.sla_due_at !== null && new Date(request.sla_due_at).getTime() < now;
  const dueText = isOpen && now !== null && request.sla_due_at ? (isOverdue ? `${formatRelative(request.sla_due_at, now).replace(" ago", "")} overdue` : `Due ${formatRelative(request.sla_due_at, now)}`) : null;
  const footer = [request.assigned_to && `Handled by ${nameOf(request.assigned_to)}`, now !== null && `Asked ${formatRelative(request.created_at, now)}`].filter(Boolean).join(" · ");

  return (
    <article className={inDrawer ? "flex flex-col gap-5" : `animate-enter lift panel flex flex-col gap-4 p-5 ${isOverdue ? "border-black!" : ""}`} style={inDrawer ? undefined : enterDelay(index)}>
      {inDrawer ? (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${isOpen ? "bg-black text-white" : "bg-neutral-200"}`}>{humanize(request.status)}</span>
            {request.escalated_at && <span className="rounded-full border border-black px-2.5 py-0.5 text-[11px] font-medium">Escalated</span>}
            {dueText && <span className={`text-sm tabular-nums ${isOverdue ? "font-semibold" : "text-neutral-600"}`}>{dueText}</span>}
          </div>
          <Link href={`/deals/${request.deal_id}`} className="press inline-flex h-10 items-center gap-2 rounded-full border border-neutral-300 bg-white px-5 text-sm font-medium hover:border-black">
            Open deal <ArrowRight className="size-4" />
          </Link>
        </header>
      ) : (
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {/* The type opens the request on its own page (team review, 18 Dec); on that page it is plain text. */}
            {isPage ? (
              <h2 className="text-base font-semibold">{humanize(request.type)}</h2>
            ) : (
              <Link href={`/requests/${request.id}`} className="text-base font-semibold underline-offset-4 hover:underline">
                {humanize(request.type)}
              </Link>
            )}
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${isOpen ? "bg-black text-white" : "bg-neutral-100"}`}>{humanize(request.status)}</span>
            {request.escalated_at && <span className="rounded-full border border-black px-2.5 py-0.5 text-[11px] font-medium">Escalated</span>}
          </div>
          {/* The buyer first, then the deal number; the link stays even when the deal isn't in the loaded list (team review, 18 Dec). */}
          <Link href={`/deals/${request.deal_id}`} className="group mt-1 inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline">
            {[buyerName, dealNumber].filter(Boolean).join(" · ") || "Open deal"} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        {dueText && <span className={`shrink-0 text-sm font-semibold tabular-nums ${isOverdue ? "text-black" : "text-neutral-700"}`}>{dueText}</span>}
      </header>
      )}

      {/* The new quantity, on its own row so it isn't missed (issue 1). */}
      {requestedQuantity && (
        <p className="rounded-2xl border border-black px-4 py-3 text-sm">
          <span className="font-semibold">Requested quantity: {requestedQuantity.requested}</span>
          {requestedQuantity.current && <span className="font-semibold text-neutral-700"> (was {requestedQuantity.current})</span>}
        </p>
      )}

      {/* Phone and tablet (team, 23 Dec): a flat box with a thin line, so the buyer's words read as text, not a button. */}
      <blockquote className={`rounded-2xl px-4 py-3 text-sm ${inDrawer ? "lg:panel max-lg:border max-lg:border-neutral-200" : "bg-black/[0.03]"}`}>
        “{request.buyer_text}”
        {request.buyer_text_en && request.buyer_text_en !== request.buyer_text && <p className="mt-1.5 text-xs text-neutral-500">{request.buyer_text_en}</p>}
      </blockquote>

      {otherFields.length > 0 && (
        // Phone and tablet (team, 23 Dec): the same box size as the quantity and the buyer's words above it.
        <dl className={inDrawer ? "panel space-y-2 p-5 max-lg:rounded-2xl! max-lg:px-4 max-lg:py-3" : "space-y-1.5"}>
          {otherFields.map((field, fieldIndex) => {
            const { label, change } = describeField(field);
            return (
              // Usability review (18 Dec): label and change in the same font and weight, dark enough to read at a glance.
              <div key={fieldIndex} className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold">
                <dt className="text-neutral-700">{label}</dt>
                <dd className="text-black">{change}</dd>
              </div>
            );
          })}
        </dl>
      )}

      {request.ai_notes && <p className="text-sm font-semibold text-neutral-700 max-lg:hidden">AI note: {request.ai_notes}</p>}
      {footer && <p className="text-sm font-semibold text-neutral-700 max-lg:hidden">{footer}</p>}
      {/* Phone and tablet (team, 23 Dec): the AI note, who handles it and when it was asked in one card of labelled rows. */}
      {(request.ai_notes || request.assigned_to || now !== null) && (
        <dl className="divide-y divide-dashed divide-neutral-200 rounded-2xl border border-neutral-200 bg-white px-4 text-sm lg:hidden">
          {request.ai_notes && (
            <div className="py-3">
              <dt className="text-xs text-neutral-500">AI note</dt>
              <dd className="mt-1 font-medium">{request.ai_notes}</dd>
            </div>
          )}
          {request.assigned_to && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-xs text-neutral-500">Handled by</dt>
              <dd className="font-medium">{nameOf(request.assigned_to)}</dd>
            </div>
          )}
          {now !== null && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-xs text-neutral-500">Asked</dt>
              <dd className="font-medium">{formatRelative(request.created_at, now)}</dd>
            </div>
          )}
        </dl>
      )}
      {request.decline_reason && <p className="text-sm">Declined: {request.decline_reason}</p>}
      {/* Shown as soon as the backend sends closed_at (being added to ChangeRequestOut). */}
      {hasResult && <RequestResult request={request} />}
      {/* Declined (or closed without a quote): the reason above, and the close date once the backend sends closed_at. */}
      {!isOpen && !hasResult && request.closed_at && <p className="text-xs text-neutral-500">Closed on {formatDateTime(request.closed_at)}</p>}

      {isOpen && mode === "VIEW" && isWaitingForApproval && revision && (
        <p className="text-sm font-medium">Revision v{revision.version_no} waiting for approval. Approving it closes this request.</p>
      )}
      {isOpen && mode === "VIEW" && (
        // mt-auto: in a row of cards (all as tall as the tallest), the buttons line up at the bottom.
        // Phone and tablet (team, 23 Dec): even buttons in two columns; with three, the first (Start) takes the full row.
        <div className="mt-auto flex flex-wrap gap-2 max-lg:grid max-lg:grid-cols-2 max-lg:*:w-full max-lg:[&>*:first-child:nth-last-child(3)]:col-span-2 max-lg:[&>p]:col-span-2">
          {/* §13: take the request first; the time limit keeps running. */}
          {request.status === "open" && (
            <Button onClick={() => void startRequest(request)}>
              <Play className="size-4" /> Start working on this
            </Button>
          )}
          {request.quote_version_id && (
            <Button variant="secondary" onClick={() => setMode("REVISE")}>
              Revise quote
            </Button>
          )}
          <Button variant="secondary" onClick={() => setMode("DECLINE")}>
            Decline
          </Button>
          {canResolve && revision && <Button onClick={() => void resolveRequest(request, revision.id)}>Resolve with v{revision.version_no}</Button>}
          {!request.quote_version_id && <p className="self-center text-xs text-neutral-500">No quote yet: answer the buyer from the deal page.</p>}
        </div>
      )}

      {mode === "REVISE" &&
        (quoteVersion ? (
          <QuoteEditForm
            version={quoteVersion}
            title={`Revise version ${quoteVersion.version_no}`}
            prefill={revisePrefillOf(request)}
            onSubmit={(edits) => reviseForRequest(request, edits)}
            onCancel={() => setMode("VIEW")}
          />
        ) : (
          <div className="h-24 animate-pulse rounded-3xl bg-neutral-100" />
        ))}

      {mode === "DECLINE" && (
        <FormCard
          title="Decline request"
          submitLabel="Decline"
          canSubmit={reason.trim() !== ""}
          onSubmit={() => void declineRequest(request, reason.trim()).then((result) => result && setMode("VIEW"))}
          onCancel={() => setMode("VIEW")}
        >
          <TextArea label="Reason (the buyer is told)" autoFocus value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} />
        </FormCard>
      )}
    </article>
  );
}

"use client";

import { ArrowLeft, CalendarDays, Clock, Package, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { lostReasonLabel } from "@/config/stages";
import { useChangeRequests } from "@/lib/api/change-requests";
import { useDeal } from "@/lib/api/crm";
import { channelLabel, formatCount, formatDate, formatRelative, humanize, languageName } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { ActivityChat } from "@/components/deal/ActivityChat";
import { BuyerConversation } from "@/components/deal/BuyerConversation";
import { AiCard, OwnerValue, StageActions } from "@/components/deal/DealActions";
import { DealControlsCard, OpenRequestBanner } from "@/components/deal/DealControls";
import { DealLines } from "@/components/deal/DealLines";
import { DealOrder } from "@/components/deal/DealOrder";
import { QuotePanel } from "@/components/deal/QuotePanel";
import { WinbackPanel } from "@/components/deal/WinbackPanel";
import { RequestCard } from "@/components/requests/RequestCard";
import { StageProgress } from "@/components/StageProgress";
import { Avatar, DealFlag, DetailList, ErrorState, LoadingState, Section, StageTag, StatCard, enterDelay } from "@/components/ui";

/** 2.14 (17 Dec): "14:05, Asia/Riyadh": the buyer's own clock, which follow-ups and messages keep to. */
function localTimeOf(zone: string, now: number | null): string {
  if (now === null) return zone;
  try {
    return `${new Date(now).toLocaleTimeString("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" })}, ${zone}`;
  } catch {
    return zone; // a zone this browser doesn't know
  }
}

/** "in 2h" → "In 2h": a card's value starts with a capital (usability review, 18 Dec). */
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Requirement fields as people say them, for the "Missing:" line; any other code is humanized. */
const MISSING_FIELD_LABEL: Record<string, string> = {
  product_id: "Product",
  product_text: "Product",
  spec: "Product details",
  quantity: "Quantity",
  unit: "Unit",
  delivery_country: "Delivery country",
  delivery_city: "Delivery city",
  needed_by: "Needed-by date",
};

/** The buyer's open change requests on this deal (§13), each with its own actions. */
function DealRequests({ dealId }: { dealId: string }) {
  const { data: requests } = useChangeRequests("open", dealId);
  if (!requests?.length) return null;
  return (
    <>
      {requests.map((request, index) => (
        <RequestCard key={request.id} request={request} index={index} />
      ))}
    </>
  );
}

export function DealDetail({ id }: { id: string }) {
  const { data: deal, error } = useDeal(id);
  const { nameOf } = useStaffNames();
  const now = useNow();
  const isLoaded = Boolean(deal);
  // Bug 21: "View channel" on Contacts opens /deals/{id}#activity; the chat appears only once the deal has loaded.
  useEffect(() => {
    if (isLoaded && window.location.hash === "#activity") document.getElementById("activity")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isLoaded]);

  if (error && !deal) {
    return error.status === 404 || error.status === 403 ? (
      <div className="py-20 text-center">
        <p className="text-sm text-neutral-500">This deal doesn&apos;t exist or isn&apos;t assigned to you.</p>
        <Link href="/pipeline" className="mt-3 inline-block text-sm font-medium underline">
          Back to leads
        </Link>
      </div>
    ) : (
      <ErrorState message={error.message} />
    );
  }
  if (!deal) return <LoadingState />;

  const { contact } = deal;
  const title = contact.full_name ?? deal.number;
  const firstRequirement = deal.requirements[0];
  // 4 Dec (Bug_Fix_1): a deal can hold several product lines; the header and cards no longer show only line 1
  const moreLines = deal.requirements.length - 1;
  const productLabel = firstRequirement?.product_text ? `${firstRequirement.product_text}${moreLines > 0 ? ` + ${moreLines} more` : ""}` : null;
  const isOverdue = now !== null && deal.next_action_at !== null && new Date(deal.next_action_at).getTime() < now;

  return (
    // Usability review (18 Dec): the full width with the same side space as Overview; on a laptop every row has a fixed
    // height and a long card scrolls inside itself (like Overview's lists), so no card grows the page.
    <div className="space-y-4 md:space-y-5 lg:[&_.section-body]:overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <Link href="/pipeline" className="group press glass inline-flex h-10 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-medium shadow-sm transition-colors hover-white">
          <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" /> Leads
        </Link>
      </div>

      <header className="animate-enter flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={title} size="lg" inverted />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              {/* A long name with no spaces breaks onto the next line instead of running off the screen; at most 3 lines. */}
              <h1 className="line-clamp-3 min-w-0 text-4xl font-light tracking-tight wrap-anywhere md:text-5xl" title={title}>
                {title}
              </h1>
              <StageTag stage={deal.stage} />
              <DealFlag deal={deal} />
              {/* #103: a basic deal (description and one channel) is priced by hand. */}
              {deal.qualification === "basic" && !["WON", "LOST"].includes(deal.stage) && <span className="rounded-full border border-black px-2.5 py-1 text-[10px] font-semibold">Pricing needed</span>}
              {/* #320 (16 Dec): a drafted quote waits for Approval 1; the stage moves only when it is sent. */}
              {deal.quotation_in_progress && <span className="rounded-full border border-black px-2.5 py-1 text-[10px] font-semibold">Quotation in progress</span>}
              {deal.taken_over_by && <span className="rounded-full bg-black px-2.5 py-1 text-[10px] font-semibold text-white">Taken over by {nameOf(deal.taken_over_by)}</span>}
            </div>
            <p className="mt-1 text-sm text-neutral-500">{[deal.number, productLabel].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <StageActions deal={deal} />
      </header>

      <div className="animate-enter lift panel px-6 py-5" style={enterDelay(1)}>
        <StageProgress stage={deal.stage} />
      </div>

      {deal.lost_reason && (
        <p className="animate-enter lift rounded-full bg-black px-5 py-3 text-sm text-white shadow-sm" style={enterDelay(2)}>
          <span className="font-semibold">Lost:</span> {lostReasonLabel(deal.lost_reason)}
          {deal.lost_note && ` · ${deal.lost_note}`}
        </p>
      )}
      <OpenRequestBanner deal={deal} />
      {deal.missing_fields.length > 0 && (
        <p className="animate-enter glass rounded-full px-5 py-3 text-sm shadow-sm" style={enterDelay(2)}>
          <span className="font-semibold">Missing:</span> {deal.missing_fields.map((field) => MISSING_FIELD_LABEL[field] ?? humanize(field)).join(", ")}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={3} icon={Clock} label={isOverdue ? "Overdue" : "Next action"} value={deal.next_action_at && now !== null ? capitalize(formatRelative(deal.next_action_at, now)) : "—"} />
        <StatCard index={4} icon={Package} label="Quantity" value={moreLines > 0 ? `${deal.requirements.length} lines` : firstRequirement?.quantity ? formatCount(firstRequirement.quantity) : "—"} />
        <StatCard index={5} icon={CalendarDays} label="Needed by" value={firstRequirement?.needed_by ? formatDate(firstRequirement.needed_by) : "—"} />
        <StatCard index={6} icon={UserRound} label="Salesperson" value={<OwnerValue deal={deal} />} />
      </div>

      {/* Usability review (18 Dec): rows like Overview, the cards of a row the same height and lined up. On a phone or
          tablet it is one column, the buyer's reply box first. */}
      {/* Row 1: the conversation. The AI and Buyer cards keep their full size (the Buyer card never scrolls inside,
          usability review 18 Dec); the row is as tall as that column (at least 28rem) and the chat fills the same
          height, scrolling inside its card. */}
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:min-h-[28rem] lg:grid-cols-3">
        <div id="activity" className="relative scroll-mt-20 lg:col-span-2">
          <ActivityChat deal={deal} className="lg:absolute lg:inset-0" />
        </div>
        <div className="order-first flex flex-col gap-4 md:gap-5 lg:order-none [&>*:last-child]:flex-1">
          <AiCard deal={deal} now={now} />
          <BuyerConversation deal={deal} />
        </div>
      </div>

      {/* Row 2: what needs an answer or follows the win, full width and only when there is one. */}
      <DealRequests dealId={deal.id} />
      <WinbackPanel deal={deal} />
      <DealOrder deal={deal} />

      {/* Rows 3 and 4: two cards side by side, each stretched to the taller one. */}
      {/* A form opened in a card (edit a line, revise the quote, delete…) makes its row grow to fit, so the form never
          scrolls inside the small fixed card (usability review, 18 Dec). */}
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:h-[26rem] lg:grid-cols-3 lg:has-[form]:h-auto">
        <div className="flex min-h-0 flex-col lg:col-span-2 [&>*]:min-h-0 [&>*]:flex-1">
          <QuotePanel deal={deal} />
        </div>
        <div className="flex min-h-0 flex-col [&>*]:min-h-0 [&>*]:flex-1">
          <DealControlsCard deal={deal} now={now} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:h-[22rem] lg:grid-cols-3 lg:has-[form]:h-auto">
        <div className="flex min-h-0 flex-col lg:col-span-2 [&>*]:min-h-0 [&>*]:flex-1">
          <DealLines deal={deal} />
        </div>
        <div className="flex min-h-0 flex-col [&>*]:min-h-0 [&>*]:flex-1">
          <Section title="Contact" index={5}>
            <DetailList
              items={[
                ["Name", contact.full_name],
                // #179 (16 Dec): the buyer confirmed their details in the chat (✓✓); the AI never sees them.
                ["Details", deal.buyer_confirmed ? "✓✓ Confirmed by the buyer" : deal.buyer_identified ? "Not confirmed yet" : "Website visitor (not identified)"],
                ["Company", contact.company?.name],
                ["Phone", contact.phone_e164],
                // Only a problem with the number is worth a line ("valid" and "unknown" are not).
                ["Phone status", contact.phone_status && !["valid", "unknown"].includes(contact.phone_status) && `${humanize(contact.phone_status)} number${contact.phone_status_at ? ` · ${formatDate(contact.phone_status_at)}` : ""}`],
                ["WhatsApp", contact.whatsapp_e164],
                ["WhatsApp name", contact.whatsapp_profile_name],
                ["Email", contact.email],
                // 4 Dec (§1.1): a buyer who joined on Telegram.
                ["Telegram", contact.telegram_chat_id && "Connected"],
                ["Contact via", contact.preferred_channel && channelLabel(contact.preferred_channel)],
                ["Language", contact.language && languageName(contact.language)],
                // 17 Dec (step 14): from the phone's country or the delivery country; follow-ups keep to it.
                ["Buyer's local time", contact.timezone && localTimeOf(contact.timezone, now)],
              ]}
            />
            {/* #216 / #297: a wrong or changed phone, email or Telegram id is corrected on the contact */}
            <Link href={`/contacts?contact=${contact.id}`} className="mt-4 inline-block text-sm font-medium underline underline-offset-4">
              Correct the phone, email or Telegram
            </Link>
          </Section>
        </div>
      </div>
    </div>
  );
}

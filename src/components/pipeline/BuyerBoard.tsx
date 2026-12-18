"use client";

import { ArrowRight, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { stageLabel } from "@/config/stages";
import type { BuyerCard } from "@/lib/api/crm";
import { formatRelative } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { type Column, DataTable } from "@/components/DataTable";

/** "650 ml container", or "650 ml container +1" when the deal has more lines. */
export function productsLine(products: string[] | undefined): string {
  if (!products?.length) return "Product not given yet";
  return products.length > 1 ? `${products[0]} +${products.length - 1}` : products[0];
}

const nameOf = (card: BuyerCard) => (card.identified ? card.name || "Buyer (name not given)" : "Website visitor (not identified)");

/** The buyer's newest deal: the one a click opens and whose stage the row shows. */
const latestDeal = (card: BuyerCard) => [...card.deals].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];

const stageOf = (deal: BuyerCard["deals"][number]) => (deal.quotation_in_progress ? "Quotation in progress" : stageLabel(deal.stage));

/** Buyers A to Z by name (usability review, 18 Dec); website visitors not identified yet come last. */
const byName = (a: BuyerCard, b: BuyerCard) => Number(!a.identified) - Number(!b.identified) || nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: "base" });

/**
 * #180 (16 Dec): the pipeline by buyer, as a clean table like the reference (usability review, 18 Dec): one line per
 * buyer, one fact per column. A website visitor nobody can reach yet shows as "Website visitor (not identified)";
 * once their phone or email is known, the deal moves under the buyer's own row. A click on a row opens the buyer's
 * only deal; a buyer with more deals opens the list of them under the row, newest first, and a deal opens from there
 * (handoff 16 Dec §2.1: one card per buyer holding the buyer's deals, each with its stage).
 */
export function BuyerBoard({ cards, ownerName }: { cards: BuyerCard[]; ownerName: (id: string | null) => string }) {
  const now = useNow();
  const router = useRouter();
  const [openBuyerId, setOpenBuyerId] = useState<string | null>(null);
  const columns: Column<BuyerCard>[] = [
    {
      label: "Buyer",
      cell: (card) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{nameOf(card)}</span>
          {card.confirmed && <CheckCheck className="size-4 shrink-0" aria-label="Confirmed by the buyer" />}
        </span>
      ),
      width: "19%",
    },
    { label: "Company", cell: (card) => card.company?.name ?? "—", width: "16%" },
    { label: "Phone", cell: (card) => card.phone ?? "—", width: "13%" },
    { label: "Email", cell: (card) => card.email ?? "—", width: "18%" },
    { label: "Deals", cell: (card) => card.deals.length, width: "7%" },
    {
      label: "Stage",
      // The newest deal's stage, as plain text (a status, not a button).
      cell: (card) => {
        const deal = latestDeal(card);
        return deal ? stageOf(deal) : "—";
      },
      width: "12%",
    },
    { label: "Owner", cell: (card) => ownerName(latestDeal(card)?.owner_user_id ?? null), width: "7%" },
    { label: "Last active", cell: (card) => (now === null ? "" : formatRelative(card.last_activity_at, now)), width: "8%" },
  ];

  return (
    <DataTable
      rows={[...cards].sort(byName)}
      columns={columns}
      rowKey={(card) => card.contact_id}
      activeKey={openBuyerId}
      onRowClick={(card) => {
        if (card.deals.length > 1) return setOpenBuyerId(openBuyerId === card.contact_id ? null : card.contact_id);
        const deal = latestDeal(card);
        if (deal) router.push(`/deals/${deal.id}`);
      }}
      expanded={(card) => <BuyerDeals card={card} ownerName={ownerName} now={now} />}
      minWidth={1080}
      emptyText="No buyers match"
      // Phone / tablet: one compact line per buyer, like a contact list: name, company · phone, stage and time.
      mobileCard={(card) => {
        const deal = latestDeal(card);
        return (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="truncate">{nameOf(card)}</span>
                {card.confirmed && <CheckCheck className="size-3.5 shrink-0" aria-label="Confirmed by the buyer" />}
              </p>
              <p className="truncate text-xs font-medium text-neutral-600">{[card.company?.name, card.phone].filter(Boolean).join(" · ") || "—"}</p>
            </div>
            <div className="max-w-[40%] shrink-0 text-right text-xs">
              <p className="truncate font-bold">{deal ? stageOf(deal) : "—"}</p>
              {now !== null && <p className="font-medium text-neutral-500">{formatRelative(card.last_activity_at, now)}</p>}
            </div>
          </div>
        );
      }}
    />
  );
}

/** One buyer's deals, newest first: one line each (number, products, stage, salesperson, last change), opening the deal. */
function BuyerDeals({ card, ownerName, now }: { card: BuyerCard; ownerName: (id: string | null) => string; now: number | null }) {
  const deals = [...card.deals].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return (
    <ul className="divide-y divide-dashed divide-neutral-200 rounded-2xl border border-neutral-200 p-1">
      {deals.map((deal) => (
        <li key={deal.id}>
          <Link href={`/deals/${deal.id}`} className="press group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors hover:bg-black/5">
            <span className="w-16 shrink-0 font-semibold tabular-nums">{deal.number}</span>
            <span className="min-w-0 flex-1 truncate text-neutral-700">{productsLine(deal.products)}</span>
            <span className="hidden shrink-0 font-semibold sm:inline">{stageOf(deal)}</span>
            <span className="hidden w-24 shrink-0 truncate text-neutral-500 md:inline">{ownerName(deal.owner_user_id)}</span>
            {now !== null && <span className="hidden w-16 shrink-0 text-right text-xs text-neutral-500 sm:inline">{formatRelative(deal.updated_at, now)}</span>}
            <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </Link>
          {/* On a phone the stage sits under the number, as the line is narrow. */}
          <p className="px-3 pb-2 text-xs font-semibold sm:hidden">{stageOf(deal)}</p>
        </li>
      ))}
    </ul>
  );
}

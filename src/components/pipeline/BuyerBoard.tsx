"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { stageLabel } from "@/config/stages";
import type { BuyerCard } from "@/lib/api/crm";
import { formatRelative } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { type Column, DataTable } from "@/components/DataTable";
import { SideDrawer } from "@/components/SideDrawer";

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
 * once their phone or email is known, the deal moves under the buyer's own row. Like the Catalog (team review, 19 Dec),
 * a click on a row opens the buyer in a side panel with their deals, newest first; a deal opens from there (handoff
 * 16 Dec §2.1: one card per buyer holding the buyer's deals, each with its stage).
 */
/** An email that may break onto a second line right after its "@". */
const EmailText = ({ email }: { email: string }) => {
  const at = email.indexOf("@");
  return at < 0 ? <>{email}</> : <>{email.slice(0, at + 1)}<wbr />{email.slice(at + 1)}</>;
};

export function BuyerBoard({ cards, ownerName }: { cards: BuyerCard[]; ownerName: (id: string | null) => string }) {
  const now = useNow();
  const [openBuyerId, setOpenBuyerId] = useState<string | null>(null);
  const openCard = cards.find((card) => card.contact_id === openBuyerId);
  const columns: Column<BuyerCard>[] = [
    {
      label: "Buyer",
      cell: nameOf,
      width: "15%",
    },
    // Team review (22 Dec): long text wraps onto a second line instead of being cut with "…"; an email breaks after
    // its "@" ("joseph@" / "spiceroutecatering.in"), not in the middle of a word.
    { label: "Company", cell: (card) => card.company?.name ?? "—", width: "15%", wrap: true },
    { label: "Phone", cell: (card) => card.phone ?? "—", width: "14%" },
    { label: "Email", cell: (card) => (card.email ? <EmailText email={card.email} /> : "—"), width: "19%", wrap: true },
    { label: "Deals", cell: (card) => card.deals.length, width: "7%" },
    {
      label: "Stage",
      // The newest deal's stage, as plain text (a status, not a button).
      cell: (card) => {
        const deal = latestDeal(card);
        return deal ? stageOf(deal) : "—";
      },
      width: "12%",
      wrap: true,
    },
    { label: "Owner", cell: (card) => ownerName(latestDeal(card)?.owner_user_id ?? null), width: "10%", wrap: true },
    { label: "Last active", cell: (card) => (now === null ? "" : formatRelative(card.last_activity_at, now)), width: "8%" },
  ];

  return (
    <>
    <DataTable
      rows={[...cards].sort(byName)}
      columns={columns}
      rowKey={(card) => card.contact_id}
      activeKey={openBuyerId}
      onRowClick={(card) => setOpenBuyerId(card.contact_id)}
      minWidth={1080}
      emptyText="No buyers match"
      showMoreOnPhone
      phoneOpenLabel="Open buyer"
      // Phone and tablet (team review, 22 Dec): only the buyer's name; a tap opens their details.
      // Team review (22 Dec): the name and one important fact, how many deals.
      mobileCard={(card) => (
        <>
          <p className="text-sm font-semibold wrap-break-word">{nameOf(card)}</p>
          <p className="mt-0.5 text-xs text-neutral-600">
            {card.deals.length} {card.deals.length === 1 ? "deal" : "deals"}
          </p>
        </>
      )}
    />
    {openCard && (
      <SideDrawer title={nameOf(openCard)} onClose={() => setOpenBuyerId(null)}>
        <div className="space-y-2">
          <p className="px-1 text-xs font-bold tracking-wide uppercase">Deals · {openCard.deals.length}</p>
          <BuyerDeals card={openCard} ownerName={ownerName} now={now} />
        </div>
      </SideDrawer>
    )}
    </>
  );
}

/**
 * One buyer's deals, newest first, in the same table as every list (team review, 19 Dec: with headings, white hover);
 * a row opens the deal.
 */
/** "D-2026-00010" → "D-10": the deal's own count, without the year and the leading zeros. */
const shortDealNumber = (number: string) => {
  const count = Number(number.split("-").at(-1));
  return Number.isFinite(count) ? `D-${count}` : number;
};

function BuyerDeals({ card, ownerName, now }: { card: BuyerCard; ownerName: (id: string | null) => string; now: number | null }) {
  const router = useRouter();
  type BuyerDeal = BuyerCard["deals"][number];
  const columns: Column<BuyerDeal>[] = [
    // Team review (19 Dec): the short number (D-2026-00010 → D-10); the full one shows on hover.
    { label: "Deal", cell: (deal) => <span className="whitespace-nowrap" title={deal.number}>{shortDealNumber(deal.number)}</span>, width: "14%" },
    { label: "Product", cell: (deal) => productsLine(deal.products), wrap: true, width: "32%" },
    { label: "Stage", cell: stageOf, wrap: true, width: "20%" },
    { label: "Owner", cell: (deal) => ownerName(deal.owner_user_id), wrap: true, width: "16%" },
    { label: "Updated", cell: (deal) => (now === null ? "" : formatRelative(deal.updated_at, now)), wrap: true, width: "16%" },
  ];
  return (
    <DataTable
      rows={[...card.deals].sort((a, b) => b.updated_at.localeCompare(a.updated_at))}
      columns={columns}
      rowKey={(deal) => deal.id}
      onRowClick={(deal) => router.push(`/deals/${deal.id}`)}
      minWidth={480}
      pageSize={Infinity}
      emptyText="No deals"
      mobileCard={(deal) => (
        <>
          <p className="flex justify-between gap-3 text-sm font-semibold">
            <span>{deal.number}</span>
            <span>{stageOf(deal)}</span>
          </p>
          <p className="mt-0.5 text-xs wrap-break-word text-neutral-600">{productsLine(deal.products)}</p>
        </>
      )}
    />
  );
}

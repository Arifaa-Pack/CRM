"use client";

import { CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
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
 * newest deal.
 */
export function BuyerBoard({ cards, ownerName }: { cards: BuyerCard[]; ownerName: (id: string | null) => string }) {
  const now = useNow();
  const router = useRouter();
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
      onRowClick={(card) => {
        const deal = latestDeal(card);
        if (deal) router.push(`/deals/${deal.id}`);
      }}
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

"use client";

import { CheckCheck, Mail, Phone } from "lucide-react";
import Link from "next/link";
import type { BuyerCard } from "@/lib/api/crm";
import { formatRelative } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { Avatar, DealFlag, StageTag, enterDelay } from "@/components/ui";

/** "650 ml container", or "650 ml container +1" when the deal has more lines. */
export function productsLine(products: string[] | undefined): string {
  if (!products?.length) return "Product not given yet";
  return products.length > 1 ? `${products[0]} +${products.length - 1}` : products[0];
}

/**
 * #180 (16 Dec): the pipeline by buyer. One card per buyer (name, company, phone and email, ✓✓ once the buyer
 * confirmed them, #179) holding the buyer's deals, one per product, each with its stage. A website visitor nobody
 * can reach yet sits on a "Website visitor (not identified)" card; once their phone or email is known, the deal
 * moves under the buyer's own card.
 */
export function BuyerBoard({ cards, ownerName }: { cards: BuyerCard[]; ownerName: (id: string | null) => string }) {
  const now = useNow();
  return (
    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {cards.map((card, index) => {
        const name = card.identified ? card.name || "Buyer (name not given)" : "Website visitor (not identified)";
        return (
          <section key={card.contact_id} style={enterDelay(index)} className="animate-enter lift panel p-5">
            <header className="flex items-start gap-3">
              <Avatar name={card.identified && card.name ? card.name : "?"} size="md" inverted={!card.identified} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 font-semibold">
                  <span className="truncate">{name}</span>
                  {card.confirmed && (
                    <span title="The buyer confirmed these contact details" className="shrink-0">
                      <CheckCheck className="size-4" aria-label="Confirmed by the buyer" />
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-neutral-500">
                  {card.company ? (
                    <Link href={`/contacts?company=${card.company.id}`} className="hover:text-black hover:underline">
                      {card.company.name}
                    </Link>
                  ) : card.identified ? (
                    "No company given"
                  ) : (
                    "No phone or email yet: their deals join the buyer's card once they are known"
                  )}
                </p>
              </div>
              {now !== null && <span className="shrink-0 text-[11px] text-neutral-500">{formatRelative(card.last_activity_at, now)}</span>}
            </header>
            {(card.phone || card.email) && (
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600">
                {card.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3" /> {card.phone}
                  </span>
                )}
                {card.email && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <Mail className="size-3 shrink-0" /> <span className="truncate">{card.email}</span>
                  </span>
                )}
              </p>
            )}
            <ul className="mt-4 divide-y divide-dashed divide-neutral-200 border-t border-dashed border-neutral-200">
              {card.deals.map((deal) => (
                <li key={deal.id}>
                  <Link href={`/deals/${deal.id}`} className="flex items-center justify-between gap-3 py-2.5 transition-opacity hover:opacity-70">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{productsLine(deal.products)}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        {[deal.number, ownerName(deal.owner_user_id), deal.quotation_in_progress ? "Quotation in progress" : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <DealFlag deal={deal} />
                      <StageTag stage={deal.stage} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

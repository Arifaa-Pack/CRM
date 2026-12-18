"use client";

import Link from "next/link";
import { useState } from "react";
import { can } from "@/config/roles";
import { hasMfaSession } from "@/lib/api/client";
import { type RepriceResult, repriceQuotes, useOutdatedQuotes } from "@/lib/api/outdated-quotes";
import { useSession } from "@/store/session";
import { Button, CAPS_LABEL } from "@/components/ui";

const DIRECTION_LABEL = { down: "Prices down", up: "Prices up", mixed: "Some up, some down" } as const;

/**
 * D64: after a price-list change, the sent quotes whose prices are now different. The manager re-prices the chosen
 * ones (or all) in one click; each buyer gets the updated quote. Quotes that can't be re-priced are listed with why.
 */
export function OutdatedQuotes() {
  const { role } = useSession();
  const canReprice = can(role, "REPRICE_QUOTES");
  const { data: quotes } = useOutdatedQuotes(canReprice);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  // The outcome, with the deal numbers as they were when the click was made (re-priced ones leave the list).
  const [result, setResult] = useState<(RepriceResult & { numbers: Record<string, string> }) | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const hasMfa = hasMfaSession();

  if (!canReprice || (!quotes?.length && !result)) return null;

  const toggle = (dealId: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(dealId)) next.add(dealId);
      return next;
    });
  const reprice = async (dealIds: string[] | null) => {
    setIsBusy(true);
    const outcome = await repriceQuotes(dealIds);
    setIsBusy(false);
    if (outcome) {
      setResult({ ...outcome, numbers: Object.fromEntries((quotes ?? []).map((quote) => [quote.deal_id, quote.deal_number])) });
      setChosen(new Set());
    }
  };

  return (
    <section className="animate-enter panel mb-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {/* Usability review (18 Dec): the card heading in black bold capitals, the text dark (like the Requests card). */}
          <h2 className={CAPS_LABEL}>Quotes with outdated prices</h2>
          <p className="mt-1 text-sm font-semibold text-neutral-700">Sent quotes whose catalogue price changed. Re-pricing sends each buyer the updated quote.</p>
        </div>
        {!!quotes?.length && (
          <div className="flex flex-wrap gap-2">
            {chosen.size > 0 && (
              <Button variant="secondary" disabled={!hasMfa || isBusy} onClick={() => void reprice([...chosen])}>
                Re-price {chosen.size} selected
              </Button>
            )}
            <Button disabled={!hasMfa || isBusy} onClick={() => void reprice(null)}>
              Re-price all ({quotes.length})
            </Button>
          </div>
        )}
      </div>
      {!hasMfa && <p className="mt-2 text-xs font-medium">Needs the two-step sign-in (authenticator app or emailed code)</p>}

      {!!quotes?.length && (
        <ul className="mt-3 divide-y divide-dashed divide-neutral-200">
          {quotes.map((quote) => (
            <li key={quote.deal_id} className="flex items-start gap-3 py-3">
              <input type="checkbox" checked={chosen.has(quote.deal_id)} onChange={() => toggle(quote.deal_id)} aria-label={`Choose ${quote.deal_number}`} className="mt-1 size-4 shrink-0 accent-black" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  <Link href={`/deals/${quote.deal_id}`} className="hover:underline">
                    {quote.deal_number}
                  </Link>
                  <span className="font-semibold text-neutral-700">quote v{quote.version_no}</span>
                  <span className="rounded-full bg-black/5 px-2 py-0.5 text-[11px]">{DIRECTION_LABEL[quote.direction]}</span>
                  {quote.negotiated && <span className="rounded-full border border-black px-2 py-0.5 text-[11px]">Negotiated price</span>}
                </p>
                <ul className="mt-1 space-y-0.5 text-sm font-semibold text-neutral-700">
                  {quote.changed_lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      )}

      {result && (
        <div className="mt-3 space-y-1 rounded-2xl bg-black/[0.03] p-4 text-sm">
          <p className="font-medium">
            {result.repriced.length} re-priced and sent{Object.keys(result.skipped).length > 0 && ` · ${Object.keys(result.skipped).length} skipped`}
          </p>
          {/* A skipped quote stays with its salesperson, with the reason. */}
          {Object.entries(result.skipped).map(([dealId, reason]) => (
            <p key={dealId} className="text-xs text-neutral-600">
              <Link href={`/deals/${dealId}`} className="font-medium hover:underline">
                {result.numbers[dealId] ?? "Deal"}
              </Link>{" "}
              skipped: {reason}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

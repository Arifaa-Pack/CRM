"use client";

import Link from "next/link";
import { useState } from "react";
import { createPortal } from "react-dom";
import { can } from "@/config/roles";
import { hasMfaSession } from "@/lib/api/client";
import { type OutdatedQuote, type RepriceResult, repriceQuotes, useOutdatedQuotes } from "@/lib/api/outdated-quotes";
import { useSession } from "@/store/session";
import { Button, CAPS_LABEL } from "@/components/ui";
import { type Column, DataTable, TABLE_BODY, TABLE_HEAD_ROW } from "@/components/DataTable";
import { ProductDrawer } from "@/components/products/ProductPanel";

const DIRECTION_LABEL = { down: "Prices down", up: "Prices up", mixed: "Some up, some down" } as const;

/** The quote's tags: which way the prices moved, and whether its price was negotiated. */
const QuoteTags = ({ quote }: { quote: OutdatedQuote }) => (
  <>
    <span className="rounded-full bg-black/5 px-2 py-0.5 text-[11px]">{DIRECTION_LABEL[quote.direction]}</span>
    {quote.negotiated && <span className="rounded-full border border-black px-2 py-0.5 text-[11px]">Negotiated price</span>}
  </>
);

/** "750ml Round Container: ₹7.90 → ₹7.60 per piece" → the product, or the price change, one line per changed product. */
const LineParts = ({ quote, part }: { quote: OutdatedQuote; part: "product" | "change" }) => (
  <>
    {quote.changed_lines.map((line) => {
      const cut = line.indexOf(": ");
      const text = cut < 0 ? (part === "product" ? line : "") : part === "product" ? line.slice(0, cut) : line.slice(cut + 2);
      return (
        <span key={line} className="block">
          {text}
        </span>
      );
    })}
  </>
);

/** Phone and tablet (team review, 22 Dec): a quote opened under its row: each price change, Re-price and Open deal. */
function QuoteDetails({ quote, canAct, onReprice }: { quote: OutdatedQuote; canAct: boolean; onReprice: () => void }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Quote v{quote.version_no}</span>
        <QuoteTags quote={quote} />
      </p>
      <ul className={`mt-3 text-sm ${TABLE_BODY}`}>
        {quote.changed_lines.map((line) => {
          const cut = line.indexOf(": ");
          return (
            <li key={line} className="py-2">
              <p className="font-medium wrap-break-word">{cut < 0 ? line : line.slice(0, cut)}</p>
              {cut >= 0 && <p className="mt-0.5 text-neutral-600">{line.slice(cut + 2)}</p>}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={!canAct} onClick={onReprice}>
          Re-price this quote
        </Button>
        <Link href={`/deals/${quote.deal_id}`} className="press inline-flex h-10 items-center rounded-full px-4 text-sm font-medium hover-white">
          Open deal
        </Link>
      </div>
    </div>
  );
}

/** Team review (22 Dec): a quote opened from the Reprice list, in the side panel: each price change and Re-price. */
function QuoteDrawer({ quote, canAct, onReprice, onClose }: { quote: OutdatedQuote; canAct: boolean; onReprice: () => void; onClose: () => void }) {
  // On the page itself (a portal): the glass card around the list would otherwise hold the fixed panel inside it.
  return createPortal(
    <ProductDrawer onClose={onClose} label={`${quote.deal_number} quote`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            {quote.deal_number} <span className="text-neutral-500">quote v{quote.version_no}</span>
          </h2>
          <p className="mt-2 flex flex-wrap gap-2">
            <QuoteTags quote={quote} />
          </p>
        </div>
        <button type="button" onClick={onClose} className="press rounded-full px-3 py-1.5 text-xs text-neutral-500 hover-white hover:text-black">
          Close
        </button>
      </div>
      <section className="panel p-2 [background:#fff]">
        <table className="w-full text-sm">
          <thead>
            <tr className={TABLE_HEAD_ROW}>
              <th scope="col" className="px-4 py-3">
                Product
              </th>
              <th scope="col" className="px-4 py-3">
                Price change
              </th>
            </tr>
          </thead>
          <tbody className={TABLE_BODY}>
            <tr className="align-top">
              <td className="px-4 py-3">
                <LineParts quote={quote} part="product" />
              </td>
              <td className="px-4 py-3">
                <LineParts quote={quote} part="change" />
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button disabled={!canAct} onClick={onReprice}>
          Re-price this quote
        </Button>
        <Link href={`/deals/${quote.deal_id}`} className="press inline-flex h-10 items-center rounded-full px-4 text-sm font-medium hover-white">
          Open deal
        </Link>
      </div>
    </ProductDrawer>,
    document.body,
  );
}

/**
 * D64: after a price-list change, the sent quotes whose prices are now different. The manager re-prices the chosen
 * ones (or all) in one click; each buyer gets the updated quote. Quotes that can't be re-priced are listed with why.
 */
export function OutdatedQuotes({ showEmpty = false }: { showEmpty?: boolean }) {
  const { role } = useSession();
  const canReprice = can(role, "REPRICE_QUOTES");
  const { data: quotes } = useOutdatedQuotes(canReprice);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  // The outcome, with the deal numbers as they were when the click was made (re-priced ones leave the list).
  const [result, setResult] = useState<(RepriceResult & { numbers: Record<string, string> }) | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [openDealId, setOpenDealId] = useState<string | null>(null);
  const hasMfa = hasMfaSession();
  const openQuote = quotes?.find((quote) => quote.deal_id === openDealId);

  if (!canReprice) return null;
  // On the Reprice tab the empty table says so; elsewhere nothing shows until there is a quote to re-price.
  if (!quotes || (!quotes.length && !result && !showEmpty)) return null;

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

  const columns: Column<OutdatedQuote>[] = [
    {
      label: "Choose",
      cell: (quote) => <input type="checkbox" checked={chosen.has(quote.deal_id)} onClick={(event) => event.stopPropagation()} onChange={() => toggle(quote.deal_id)} aria-label={`Choose ${quote.deal_number}`} className="size-4 accent-black" />,
      width: "6rem",
    },
    { label: "Deal", cell: (quote) => quote.deal_number, sub: (quote) => `Quote v${quote.version_no}`, width: "16%" },
    { label: "Product", cell: (quote) => <LineParts quote={quote} part="product" />, width: "32%", wrap: true },
    { label: "Price change", cell: (quote) => <LineParts quote={quote} part="change" />, width: "28%", wrap: true },
    { label: "Status", cell: (quote) => <span className="flex flex-wrap gap-1.5"><QuoteTags quote={quote} /></span>, width: "24%", wrap: true },
  ];

  return (
    <div className="mb-4">
      {/* Team review (22 Dec): a table like the other pages (deal, product, price change); a row opens the side panel. */}
      <DataTable
        rows={quotes ?? []}
        columns={columns}
        rowKey={(quote) => quote.deal_id}
        onRowClick={(quote) => setOpenDealId(quote.deal_id)}
        activeKey={openDealId}
        pageSize={Infinity}
        minWidth={640}
        emptyText="No quotes with outdated prices"
        mobileCard={(quote) => <p className="text-sm font-semibold">{quote.deal_number}</p>}
        phoneExpanded={(quote) => <QuoteDetails quote={quote} canAct={hasMfa && !isBusy} onReprice={() => void reprice([quote.deal_id])} />}
        header={
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={CAPS_LABEL}>Quotes with outdated prices</h2>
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
          </>
        }
      />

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
      {openQuote && (
        <QuoteDrawer
          quote={openQuote}
          canAct={hasMfa && !isBusy}
          onReprice={() => void reprice([openQuote.deal_id]).then(() => setOpenDealId(null))}
          onClose={() => setOpenDealId(null)}
        />
      )}
    </div>
  );
}

import type { QuoteVersion } from "@/lib/api/crm";
import { formatCount, formatMoney } from "@/lib/format";
import { isFreight } from "@/components/quote/quoteStatus";
import { TABLE_HEAD_ROW } from "@/components/DataTable";

type Line = QuoteVersion["lines"][number];

/**
 * CRM-03 (#114) and #282 (16 Dec): pieces with the item's units and the price per unit, worded like the PDF ("= 40
 * units of 500 pcs", "AED 56.35 per unit of 500 pcs"). A unit is the ERP pack, never the shipping carton. The newer
 * pieces_per_unit / units / unit_pack_price fields first, the older carton_* ones as before. Nothing extra without a
 * pack size, or on the freight line.
 */
function cartonNotes(line: Line, currency: string) {
  const size = line.pieces_per_unit ?? line.carton_qty;
  if (!size || isFreight(line)) return { quantity: null, price: null };
  const pieces = `${formatCount(String(size))} pcs`;
  const units = line.units ?? line.cartons;
  const perUnit = line.unit_pack_price ?? line.carton_price;
  return {
    quantity: units ? `= ${formatCount(units)} units of ${pieces}` : null,
    price: perUnit ? `${formatMoney(perUnit, currency)} per unit of ${pieces}` : null,
  };
}

// whitespace-normal: a long note ("AED 56.35 per unit of 500 pcs") wraps under its one-line value.
const Grey = ({ text }: { text: string | null | undefined }) => (text ? <span className="block text-xs whitespace-normal text-neutral-500">{text}</span> : null);

/** A tail of internal "key_name: value, …" pairs after " — " (the first key snake_case), as the live data shows it. */
const INTERNAL_TAIL = /\s+—\s+[a-z]+(?:_[a-z]+)+:[^,]*(?:,\s*[a-z]+(?:_[a-z]+)*:[^,]*)*$/;

/**
 * Real data (18 Dec): some lines arrive as "30 CM ALUMINIUM FOIL (…) — carton_pcs: 3, carton_plan: suggested, …".
 * The buyer-facing name stops before those internal fields; the carton notes below already say it in words.
 */
const itemName = (description: string) => description.replace(INTERNAL_TAIL, "");

export function QuoteLines({ quote }: { quote: QuoteVersion }) {
  if (quote.lines.length === 0) return null;
  return (
    <div className="mb-5">
      {/* On a phone each line is a small block (item, then qty × unit price = total), not a table to scroll sideways. */}
      <ul className="divide-y divide-dashed divide-neutral-200 sm:hidden">
        {quote.lines.map((line) => {
          const notes = cartonNotes(line, quote.currency);
          return (
            <li key={line.line_no} className="py-2.5 text-sm">
              <p>{itemName(line.description)}</p>
              <Grey text={isFreight(line) ? "Freight" : line.brand} />
              <p className="mt-0.5 flex justify-between gap-3 text-neutral-500 tabular-nums">
                <span>
                  {formatCount(line.quantity)} {line.unit} × {formatMoney(line.unit_price, quote.currency)}
                </span>
                <span className="font-medium text-black">{formatMoney(line.line_total, quote.currency)}</span>
              </p>
              <Grey text={[notes.quantity, notes.price].filter(Boolean).join(" · ")} />
            </li>
          );
        })}
      </ul>
      {/* Real data (18 Dec): the Qty, Unit price and Total headings and amounts stay on one line ("QT Y" and "AED 9. 50"
          broke in a narrow card); the item column takes the rest and wraps. A very narrow card scrolls sideways. */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="table-hover w-full text-sm">
          <thead>
            <tr className={`${TABLE_HEAD_ROW} whitespace-nowrap`}>
              <th className="w-full py-2 pr-3">Item</th>
              <th className="py-2 pr-3 text-right">Qty</th>
              <th className="py-2 pr-3 text-right">Unit price</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-neutral-200">
            {quote.lines.map((line) => {
              const notes = cartonNotes(line, quote.currency);
              return (
                <tr key={line.line_no} className="align-top">
                  <td className="min-w-48 py-2.5 pr-3">
                    {itemName(line.description)}
                    <Grey text={isFreight(line) ? "Freight" : line.brand} />
                  </td>
                  <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                    {formatCount(line.quantity)} {line.unit}
                    <Grey text={notes.quantity} />
                  </td>
                  <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                    {formatMoney(line.unit_price, quote.currency)}
                    <Grey text={notes.price} />
                  </td>
                  <td className="py-2.5 text-right font-medium whitespace-nowrap tabular-nums">{formatMoney(line.line_total, quote.currency)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

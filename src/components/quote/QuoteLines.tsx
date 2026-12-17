import type { QuoteVersion } from "@/lib/api/crm";
import { formatCount, formatMoney } from "@/lib/format";
import { isFreight } from "@/components/quote/quoteStatus";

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

const Grey = ({ text }: { text: string | null | undefined }) => (text ? <span className="block text-xs text-neutral-500">{text}</span> : null);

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
              <p>{line.description}</p>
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
      <table className="table-hover hidden w-full text-sm sm:table">
        <thead>
          <tr className="text-left text-xs text-neutral-500">
            <th className="py-2 pr-3 font-medium">Item</th>
            <th className="py-2 pr-3 text-right font-medium">Qty</th>
            <th className="py-2 pr-3 text-right font-medium">Unit price</th>
            <th className="py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-dashed divide-neutral-200">
          {quote.lines.map((line) => {
            const notes = cartonNotes(line, quote.currency);
            return (
              <tr key={line.line_no} className="align-top">
                <td className="py-2.5 pr-3">
                  {line.description}
                  <Grey text={isFreight(line) ? "Freight" : line.brand} />
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {formatCount(line.quantity)} {line.unit}
                  <Grey text={notes.quantity} />
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {formatMoney(line.unit_price, quote.currency)}
                  <Grey text={notes.price} />
                </td>
                <td className="py-2.5 text-right font-medium tabular-nums">{formatMoney(line.line_total, quote.currency)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

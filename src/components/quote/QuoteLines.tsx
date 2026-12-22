import type { QuoteVersion } from "@/lib/api/crm";
import { formatCount, formatMoney } from "@/lib/format";
import { isFreight } from "@/components/quote/quoteStatus";
import { type Fact, TABLE_BODY, TABLE_CARD, TABLE_HEAD_ROW } from "@/components/DataTable";
import { CAPS_LABEL } from "@/components/ui";

// The brand (or "Freight") under the item name. Usability review (18 Dec): no notes under Qty and Unit price; an item
// sold per unit says so in the cell itself (19 Dec, 2.3).
const Grey = ({ text }: { text: string | null | undefined }) => (text ? <span className="block text-xs whitespace-normal text-neutral-500">{text}</span> : null);

/** A tail of internal "key_name: value, …" pairs after " — " (the first key snake_case), as the live data shows it. */
const INTERNAL_TAIL = /\s+—\s+[a-z]+(?:_[a-z]+)+:[^,]*(?:,\s*[a-z]+(?:_[a-z]+)*:[^,]*)*$/;

/**
 * Real data (18 Dec): some lines arrive as "30 CM ALUMINIUM FOIL (…) — carton_pcs: 3, carton_plan: suggested, …".
 * The buyer-facing name stops before those internal fields; the carton notes below already say it in words.
 */
const itemName = (description: string) => description.replace(INTERNAL_TAIL, "");

const hasValue = ([, value]: Fact) => value !== undefined && value !== null && value !== false && value !== "";

type Line = QuoteVersion["lines"][number];
const perUnit = (line: Line) => (line.pieces_per_unit && line.pieces_per_unit > 1 && line.units ? line.pieces_per_unit : null);

/**
 * #151 / #282 (19 Dec walk-through, 2.3): an item sold per unit of N pieces reads as the buyer was told it:
 * "120 units (60,000 pcs)" and "AED 56.35 per unit of 500 pcs", never a rounded piece price that does not add up.
 */
export const quantityText = (line: Line) => {
  const per = perUnit(line);
  return per ? `${formatCount(line.units!)} units (${formatCount(line.quantity)} ${line.unit})` : `${formatCount(line.quantity)} ${line.unit}`;
};
export const priceText = (line: Line, currency: string) => {
  const per = perUnit(line);
  return per && line.unit_pack_price
    ? `${formatMoney(line.unit_pack_price, currency)} per unit of ${formatCount(per)} ${line.unit}`
    : formatMoney(line.unit_price, currency);
};

/** The same two facts in the table, on two lines each, so the Total column stays inside the card: "120 units" over
 * "60,000 pcs", "AED 56.35" over "per unit of 500 pcs". */
function QuantityCell({ line }: { line: Line }) {
  if (!perUnit(line)) return <>{quantityText(line)}</>;
  return (
    <>
      {formatCount(line.units!)} units
      <span className="block text-xs text-neutral-500">{formatCount(line.quantity)} {line.unit}</span>
    </>
  );
}
function PriceCell({ line, currency }: { line: Line; currency: string }) {
  const per = perUnit(line);
  if (!per || !line.unit_pack_price) return <>{priceText(line, currency)}</>;
  return (
    <>
      {formatMoney(line.unit_pack_price, currency)}
      <span className="block text-xs text-neutral-500">per unit of {formatCount(per)} {line.unit}</span>
    </>
  );
}

/**
 * Usability review (18 Dec): the quote as one table, like a bill: its items, then (under a line) the totals and
 * terms, each label on the left and its value on the right under the Total column. Empty facts are skipped.
 */
export function QuoteLines({ quote, facts = [] }: { quote: QuoteVersion; facts?: Fact[] }) {
  const shownFacts = facts.filter(hasValue);
  if (quote.lines.length === 0 && shownFacts.length === 0) return null;
  return (
    // The card's own width picks the layout (@container), not the screen's: on a tablet the deal column is narrow too.
    <div className="@container mb-5">
      {/* In a narrow card each line is a small block (item, then qty × unit price = total), not a table to scroll sideways. */}
      <div className={`@xl:hidden ${TABLE_CARD} px-4`}>
        <ul className={TABLE_BODY}>
          {quote.lines.map((line) => (
              <li key={line.line_no} className="py-2.5 text-sm font-semibold text-black">
                <p>{itemName(line.description)}</p>
                <Grey text={isFreight(line) ? "Freight" : line.brand} />
                <p className="mt-0.5 flex justify-between gap-3 tabular-nums">
                  <span>
                    {quantityText(line)} × {priceText(line, quote.currency)}
                  </span>
                  <span>{formatMoney(line.line_total, quote.currency)}</span>
                </p>
              </li>
          ))}
        </ul>
        {shownFacts.length > 0 && (
          <dl className={`${TABLE_BODY} ${quote.lines.length ? "border-t border-neutral-300" : ""}`}>
            {shownFacts.map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                <dt className={`${CAPS_LABEL} pt-0.5`}>{label}</dt>
                <dd className="min-w-0 text-right font-semibold wrap-break-word text-black">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {/* Real data (18 Dec): the Qty, Unit price and Total headings and amounts stay on one line ("QT Y" and "AED 9. 50"
          broke in a narrow card); the item column takes the rest and wraps. A very narrow card scrolls sideways. */}
      <div className={`hidden @xl:block ${TABLE_CARD}`}>
        {/* Team review (21 Dec): every value in black semibold, like Total, not only the Total row. */}
        <table className="table-hover w-full text-sm">
          {quote.lines.length > 0 && (
            <thead>
              <tr className={`${TABLE_HEAD_ROW} whitespace-nowrap`}>
                {/* Team review (21 Dec): set column widths, so Qty, Unit price and Total spread out evenly. */}
                <th className="w-[40%] px-4 py-3">Item</th>
                <th className="w-[20%] px-4 py-3 text-right">Qty</th>
                <th className="w-[20%] px-4 py-3 text-right">Unit price</th>
                <th className="w-[20%] px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
          )}
          <tbody className={TABLE_BODY}>
            {quote.lines.map((line) => (
                <tr key={line.line_no} className="align-middle font-semibold text-black">
                  <td className="min-w-48 px-4 py-3">
                    {itemName(line.description)}
                    <Grey text={isFreight(line) ? "Freight" : line.brand} />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                    {formatCount(line.quantity)} {line.unit}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                    {formatMoney(line.unit_price, quote.currency)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{formatMoney(line.line_total, quote.currency)}</td>
                </tr>
            ))}
          </tbody>
          {shownFacts.length > 0 && (
            <tbody className={`${TABLE_BODY} ${quote.lines.length ? "border-t border-neutral-300" : ""}`}>
              {shownFacts.map(([label, value]) => (
                <tr key={label}>
                  {/* A td, not a th: the white row hover covers td cells, so the whole row lights up. */}
                  <td className={`px-4 py-3 text-left whitespace-nowrap ${CAPS_LABEL}`}>{label}</td>
                  <td colSpan={3} className="px-4 py-3 text-right font-semibold text-black tabular-nums">
                    {value}
                  </td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
    </div>
  );
}

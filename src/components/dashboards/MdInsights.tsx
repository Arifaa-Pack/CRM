"use client";

import { Eye, UserCheck, Percent } from "lucide-react";
import { type MdInsights, type SalespersonBoard, useMdInsights } from "@/lib/api/admin";
import { formatDate, formatMoney } from "@/lib/format";
import { BarList } from "@/components/dashboards/BarList";
import { type Column, DataTable } from "@/components/DataTable";
import { CAPS_LABEL, StatCard } from "@/components/ui";

const aed = (value: number) => formatMoney(value, "AED");
const minutes = (value: number | null) => (value === null ? "—" : value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`);

/** MD view (18 Dec): the five best salespeople: most deals won first; on a tie, the one who answers faster. */
export function topSalespeople(salespeople: SalespersonBoard[]): SalespersonBoard[] {
  const response = (row: SalespersonBoard) => row.avg_response_minutes ?? Number.POSITIVE_INFINITY;
  return [...salespeople].sort((a, b) => b.deals_won - a.deals_won || response(a) - response(b)).slice(0, 5);
}

type Ranked = SalespersonBoard & { rank: number };

const TOP_COLUMNS: Column<Ranked>[] = [
  { label: "#", cell: (row) => row.rank, width: "10%" },
  { label: "Salesperson", cell: (row) => row.name, width: "40%" },
  { label: "Won", cell: (row) => row.deals_won, width: "20%", alignRight: true },
  { label: "Response", cell: (row) => minutes(row.avg_response_minutes), width: "30%", alignRight: true },
];

const TopCard = (row: Ranked) => (
  <>
    <p className="font-medium">
      {row.rank}. {row.name}
    </p>
    <p className="mt-1 text-xs text-neutral-500">
      {row.deals_won} won · {minutes(row.avg_response_minutes)} response
    </p>
  </>
);

export function TopSalespeople({ salespeople, onPick }: { salespeople: SalespersonBoard[]; onPick?: (userId: string) => void }) {
  const rows = topSalespeople(salespeople).map((row, index) => ({ ...row, rank: index + 1 }));
  return (
    <section className="space-y-3">
      <h3 className="text-lg font-medium tracking-tight">Top 5 salespeople</h3>
      <DataTable rows={rows} columns={TOP_COLUMNS} rowKey={(row) => row.user_id} onRowClick={onPick && ((row) => onPick(row.user_id))} minWidth={420} emptyText="No salespeople" mobileCard={TopCard} />
    </section>
  );
}

type WonDeal = MdInsights["won_deals"][number];

const WON_COLUMNS: Column<WonDeal>[] = [
  { label: "Deal", cell: (row) => row.number, width: "11%" },
  { label: "Buyer", cell: (row) => row.buyer, width: "22%" },
  { label: "Product", cell: (row) => row.product, width: "23%" },
  { label: "Quantity", cell: (row) => `${row.quantity.toLocaleString()} ${row.unit}`, width: "14%", alignRight: true },
  { label: "Unit price", cell: (row) => aed(row.unit_price_aed), width: "14%", alignRight: true },
  { label: "Closed at", cell: (row) => aed(row.total_aed), width: "16%", alignRight: true },
];

const WonCard = (row: WonDeal) => (
  <>
    <p className="font-medium">
      {row.number} · {row.buyer}
    </p>
    <p className="mt-1 text-xs text-neutral-500">
      {row.product} · {row.quantity.toLocaleString()} {row.unit} · {aed(row.unit_price_aed)} each · {aed(row.total_aed)} · {formatDate(row.won_at)}
    </p>
  </>
);

const hourLabel = (hour: string) => `${hour.padStart(2, "0")}:00`;
const monthLabel = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
const dateLabel = (date: string) => formatDate(`${date}T00:00:00`);
/** Busiest first. */
const busiest = (map: Record<string, number>, label: (key: string) => string): [string, number][] =>
  Object.entries(map)
    .sort(([, a], [, b]) => b - a)
    .map(([key, value]) => [label(key), value]);

/**
 * Website visitors, the price each deal closed at, best sellers and busy times. The API has none of these yet, so the
 * section appears only with sample data and is marked so.
 */
export function SampleInsights() {
  const { data } = useMdInsights(true);
  if (!data) return null;
  const { visitors, became_buyers } = data.website;
  return (
    <>
      <h2 className="flex items-baseline gap-3 pt-4 text-2xl font-light tracking-tight">
        Sales insights <span className={`${CAPS_LABEL} text-neutral-400`}>Sample data · waiting for the backend</span>
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard index={1} icon={Eye} label="Website visitors" value={visitors.toLocaleString()} />
        <StatCard index={2} icon={UserCheck} label="Became buyers" value={became_buyers.toLocaleString()} />
        <StatCard index={3} icon={Percent} label="Visitors to buyers" value={visitors ? `${((became_buyers / visitors) * 100).toFixed(1)}%` : "—"} />
      </div>
      <section className="space-y-3">
        <h3 className="text-lg font-medium tracking-tight">Won deals and their prices</h3>
        <DataTable rows={data.won_deals} columns={WON_COLUMNS} rowKey={(row) => row.number} minWidth={720} emptyText="No deals won in this period" mobileCard={WonCard} />
      </section>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarList title="Best sellers (units sold)" entries={[...data.best_sellers].sort((a, b) => b.quantity - a.quantity).map((item) => [item.product, item.quantity])} />
        <BarList title="Peak hours" entries={busiest(data.sales_by_hour, hourLabel)} format={(count) => `${count} won`} />
        <BarList title="Peak days" entries={busiest(data.sales_by_date, dateLabel)} format={(count) => `${count} won`} />
        <BarList title="Peak months" entries={busiest(data.sales_by_month, monthLabel)} format={(count) => `${count} won`} />
      </div>
    </>
  );
}

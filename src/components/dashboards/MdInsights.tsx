"use client";

import { Eye, UserCheck, Percent } from "lucide-react";
import { useState } from "react";
import { useStaffNames } from "@/hooks/useStaffNames";
import { type MdInsights, type SalespersonBoard, useMdInsights } from "@/lib/api/admin";
import { formatDate, formatMoney } from "@/lib/format";
import { BarList } from "@/components/dashboards/BarList";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { PeakSales } from "@/components/dashboards/PeakSales";
import { CAPS_LABEL, StatCard } from "@/components/ui";
import type { PhoneDetailsContent } from "@/components/PhoneAccordion";

const aed = (value: number) => formatMoney(value, "AED");
const minutes = (value: number | null) => (value === null ? "—" : value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`);

/** MD view (18 Dec): the best salespeople first: most deals won; on a tie, the one who answers faster. */
export function rankSalespeople(salespeople: SalespersonBoard[]): SalespersonBoard[] {
  const response = (row: SalespersonBoard) => row.avg_response_minutes ?? Number.POSITIVE_INFINITY;
  return [...salespeople].sort((a, b) => b.deals_won - a.deals_won || response(a) - response(b));
}

/** A table that scrolls inside its own height once it is long (team review, 19 Dec): no page tabs. */
const SCROLL_BOX = "scroll-thin max-h-[26rem] overflow-y-auto rounded-3xl";

type Ranked = SalespersonBoard & { rank: number };

const RANK_BADGE = ["1st", "2nd", "3rd"];

/** Team review (22 Dec): the top three wear a rank badge, instead of a # column; one fixed width, so all three match. */
const RankBadge = ({ rank }: { rank: number }) =>
  RANK_BADGE[rank - 1] ? <span className="w-9 shrink-0 rounded-full bg-black py-0.5 text-center text-[10px] font-semibold text-white">{RANK_BADGE[rank - 1]}</span> : null;

// Laptop and tablet (team, 26 Dec): the badge at the right end of the column, like the phone, so the badges line up.
const RankedName = ({ row }: { row: Ranked }) => (
  <span className="flex items-center justify-between gap-3">
    <span className="min-w-0 truncate">{row.name}</span>
    <RankBadge rank={row.rank} />
  </span>
);

const TOP_COLUMNS: Column<Ranked>[] = [
  { label: "Salesperson", cell: (row) => <RankedName row={row} />, width: "50%" },
  { label: "Won", cell: (row) => row.deals_won, width: "20%" },
  { label: "Response", cell: (row) => minutes(row.avg_response_minutes), width: "30%" },
];

// Phone (team, 23 Dec): the rank badge at the right end, so every badge lines up whatever the name's length.
const TopCard = (row: Ranked) => (
  <>
    <p className="flex items-center justify-between gap-3 font-medium">
      <span className="min-w-0 truncate">{row.name}</span>
      <RankBadge rank={row.rank} />
    </p>
    <p className="mt-1 text-xs text-neutral-500">
      {row.deals_won} won
    </p>
  </>
);

/** A salesperson the team board left out (no work in the period) still shows, with zeros. */
const emptyRow = (id: string, name: string): SalespersonBoard => ({ user_id: id, name, open_deals_by_stage: {}, waiting_for_me: 0, avg_response_minutes: null, quotes_sent: 0, deals_won: 0 });

/**
 * Team review (19 Dec): every salesperson, best first, with a name search; a click opens their deals on Leads. The
 * list starts from the sales staff, so it is never empty when the team board sends no rows; the board adds the numbers.
 */
export function TopSalespeople({ salespeople, onPick }: { salespeople: SalespersonBoard[]; onPick?: (userId: string) => void }) {
  const [search, setSearch] = useState("");
  const { staff } = useStaffNames();
  const needle = search.trim().toLowerCase();
  const missing = (staff ?? []).filter((member) => member.role === "sales" && !salespeople.some((row) => row.user_id === member.id)).map((member) => emptyRow(member.id, member.full_name));
  const rows = rankSalespeople([...salespeople, ...missing])
    .map((row, index) => ({ ...row, rank: index + 1 }))
    .filter((row) => !needle || row.name.toLowerCase().includes(needle));
  return (
    // Team review (19 Dec): its own card, the title and search inside it; a long list scrolls under fixed headings.
    <div className="flex max-h-[26rem] flex-col max-lg:max-h-none [&>section]:min-h-0">
      <DataTable
        rows={rows}
        columns={TOP_COLUMNS}
        rowKey={(row) => row.user_id}
        onRowClick={onPick && ((row) => onPick(row.user_id))}
        minWidth={420}
        pageSize={Infinity}
        emptyText={needle ? "Nobody matches your search" : "No salespeople"}
        mobileCard={TopCard}
        phoneOpenLabel="Open their deals"
        phoneSkip={["Won"]}
        header={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-medium tracking-tight">Top salespeople</h3>
            <SearchBox value={search} onChange={setSearch} placeholder="Search" small keepOnPhone />
          </div>
        }
      />
    </div>
  );
}

type WonDeal = MdInsights["won_deals"][number];

const WON_COLUMNS: Column<WonDeal>[] = [
  { label: "Deal", cell: (row) => row.number, width: "11%" },
  { label: "Buyer", cell: (row) => row.buyer, width: "22%" },
  { label: "Product", cell: (row) => row.product, width: "23%" },
  { label: "Quantity", cell: (row) => `${row.quantity.toLocaleString()} ${row.unit}`, width: "14%" },
  { label: "Unit price", cell: (row) => aed(row.unit_price_aed), width: "14%" },
  { label: "Closed at", cell: (row) => aed(row.total_aed), width: "16%" },
];

// Phone and tablet (team review, 22 Dec): the deal and buyer, the total on the right; a tap opens the rest under it.
const WonCard = (row: WonDeal) => (
  <p className="flex justify-between gap-3 text-sm">
    <span className="truncate font-semibold">
      {row.number} · {row.buyer}
    </span>
    <span className="shrink-0 tabular-nums">{aed(row.total_aed)}</span>
  </p>
);

const wonDetails = (row: WonDeal): PhoneDetailsContent => ({
  facts: [
    ["Product", row.product],
    ["Quantity", `${row.quantity.toLocaleString()} ${row.unit}`],
    ["Unit price", aed(row.unit_price_aed)],
    ["Won on", formatDate(row.won_at)],
  ],
});

/** Which part of the insights a phone shows (the section chips on the page): "none" hides them, null shows everything. */
export type InsightsPart = "insights" | "peak" | "none" | null;

/**
 * Website visitors, the price each deal closed at, best sellers and busy times. The API has none of these yet, so the
 * section appears only with sample data and is marked so.
 */
export function SampleInsights({ phonePart = null }: { phonePart?: InsightsPart }) {
  const { data } = useMdInsights(true);
  const [search, setSearch] = useState("");
  if (!data) return null;
  const needle = search.trim().toLowerCase();
  const wonDeals = data.won_deals.filter((row) => !needle || `${row.number} ${row.buyer} ${row.product}`.toLowerCase().includes(needle));
  const { visitors, became_buyers } = data.website;
  // Phone and tablet: only the chosen part; a laptop shows all of it.
  const onPhone = (part: "insights" | "peak") => (phonePart === null || phonePart === part ? "" : "max-lg:hidden");
  return (
    <>
      <h2 className={`flex items-baseline gap-3 pt-4 text-2xl font-light tracking-tight max-lg:flex-col max-lg:gap-1 max-lg:pt-0 max-lg:text-xl ${onPhone("insights")}`}>
        Sales insights <span className={`${CAPS_LABEL} text-neutral-400`}>Sample data · waiting for the backend</span>
      </h2>
      <div className={`grid grid-cols-2 gap-3 lg:grid-cols-3 ${onPhone("insights")}`}>
        <StatCard index={1} icon={Eye} label="Website visitors" value={visitors.toLocaleString()} />
        <StatCard index={2} icon={UserCheck} label="Became buyers" value={became_buyers.toLocaleString()} />
        <StatCard index={3} icon={Percent} label="Visitors to buyers" value={visitors ? `${((became_buyers / visitors) * 100).toFixed(1)}%` : "—"} />
      </div>
      <section className={`space-y-3 ${onPhone("insights")}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-medium tracking-tight">Deals and Prices</h3>
          <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        </div>
        <div className={SCROLL_BOX}>
          <DataTable phoneSearch={{ value: search, onChange: setSearch }} rows={wonDeals} columns={WON_COLUMNS} rowKey={(row) => row.number} minWidth={720} pageSize={Infinity} emptyText={needle ? "Nothing matches your search" : "No deals won in this period"} mobileCard={WonCard} phoneDetails={wonDetails} />
        </div>
      </section>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={onPhone("insights")}>
          <BarList title="Best Sellers" entries={[...data.best_sellers].sort((a, b) => b.quantity - a.quantity).map((item) => [item.product, item.quantity])} />
        </div>
        <div className={`grid gap-4 lg:contents ${onPhone("peak")}`}>
          <PeakSales grain="hour" counts={data.sales_by_hour} deals={data.won_deals} />
          <PeakSales grain="day" counts={data.sales_by_date} deals={data.won_deals} />
          <PeakSales grain="month" counts={data.sales_by_month} deals={data.won_deals} />
        </div>
      </div>
    </>
  );
}

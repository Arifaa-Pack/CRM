"use client";

import { useState } from "react";
import type { MdInsights } from "@/lib/api/admin";
import { formatDate, localIsoDate } from "@/lib/format";
import { BarList } from "@/components/dashboards/BarList";
import { DatePicker } from "@/components/DatePicker";
import { Dropdown } from "@/components/Dropdown";

type WonDeal = MdInsights["won_deals"][number];
type Grain = "day" | "hour" | "month";

const PICKER = "glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white";
const hourLabel = (hour: string) => `${hour.padStart(2, "0")}:00`;
const monthLabel = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
const dayLabel = (day: string) => formatDate(`${day}T00:00:00`);
const LABEL: Record<Grain, (key: string) => string> = { day: dayLabel, hour: hourLabel, month: monthLabel };
const TITLE: Record<Grain, string> = { day: "Peak days", hour: "Peak hours", month: "Peak months" };

/** The day ("2026-11-28"), hour ("11") or month ("2026-11") a deal was won, in the browser's time. */
function keyOf(deal: WonDeal, grain: Grain): string {
  const at = new Date(deal.won_at);
  if (grain === "hour") return String(at.getHours());
  const day = localIsoDate(at.getTime());
  return grain === "day" ? day : day.slice(0, 7);
}

/** The products sold in the chosen day, hour or month, most units first. */
function productsIn(deals: WonDeal[], grain: Grain, key: string): [string, number][] {
  const units = new Map<string, number>();
  deals.filter((deal) => keyOf(deal, grain) === key).forEach((deal) => units.set(deal.product, (units.get(deal.product) ?? 0) + deal.quantity));
  return [...units.entries()].sort(([, a], [, b]) => b - a);
}

/**
 * Team review (19 Dec): the busiest days, hours or months; pick one to see which products sold in it. The products
 * come from the won deals (product, quantity, won time), so no other data is needed.
 */
export function PeakSales({ grain, counts, deals }: { grain: Grain; counts: Record<string, number>; deals: WonDeal[] }) {
  const [picked, setPicked] = useState("");
  const label = LABEL[grain];
  const busiest: [string, number][] = Object.entries(counts)
    .sort(([, a], [, b]) => b - a)
    .map(([key, value]) => [label(key), value]);
  const options = grain === "hour" ? Array.from({ length: 24 }, (_, hour) => String(hour)) : Object.keys(counts).sort();

  const picker =
    grain === "day" ? (
      <DatePicker label="Pick a day" placeholder="Pick a day" value={picked} onChange={setPicked} className={`${PICKER} w-40`} />
    ) : (
      <Dropdown
        label={grain === "hour" ? "Pick an hour" : "Pick a month"}
        value={picked}
        onChange={setPicked}
        options={[{ value: "", label: grain === "hour" ? "Any hour" : "Any month" }, ...options.map((key) => ({ value: key, label: label(key) }))]}
        className={`${PICKER} ${picked ? "text-black" : "text-neutral-600"}`}
      />
    );

  return (
    <BarList
      title={picked ? `${TITLE[grain]} · ${label(picked)}` : TITLE[grain]}
      entries={picked ? productsIn(deals, grain, picked) : busiest}
      format={(value) => (picked ? `${value.toLocaleString()} units` : `${value} won`)}
      emptyText={picked ? "Nothing sold then" : undefined}
      action={
        <div className="flex items-center gap-1">
          {picker}
          {picked && (
            <button type="button" onClick={() => setPicked("")} className="press h-10 rounded-full px-3 text-sm font-medium text-neutral-500 hover-white hover:text-black">
              × Clear
            </button>
          )}
        </div>
      }
    />
  );
}

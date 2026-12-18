"use client";

import { AlarmClock, BadgeCheck, BotOff, Clock, FileClock, Inbox, ListTodo, Megaphone, Percent, Send, ShieldAlert, Tag, Trophy, Wallet } from "lucide-react";
import { type ReactNode, useState } from "react";
import { can } from "@/config/roles";
import { STAGES } from "@/config/stages";
import { type ManagerBoard, type MdBoard, type Period, type SalespersonBoard, useDashboardSummary, useEscalatedCount, useManagerBoard, useMdBoard, useSalespersonBoard } from "@/lib/api/admin";
import { channelLabel, countryName, formatMoney, humanize, localIsoDate } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useSession } from "@/store/session";
import { BarList } from "@/components/dashboards/BarList";
import { useOpenList } from "@/components/dashboards/useOpenList";
import { SampleInsights, TopSalespeople } from "@/components/dashboards/MdInsights";
import { type Column, DataTable } from "@/components/DataTable";
import { DateInput } from "@/components/forms";
import { ErrorState, LoadingState, PageHeader, StatCard } from "@/components/ui";
import { SalespersonPicker } from "@/components/dashboards/SalespersonPicker";

const DAY = 86_400_000;
const isoDate = (ms: number) => localIsoDate(ms);
const percent = (ratio: number | null) => (ratio === null ? "—" : `${(ratio * 100).toFixed(1)}%`);
const minutes = (value: number | null) => (value === null ? "—" : value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`);
const aed = (value: number) => formatMoney(value, "AED");
/** A material rate's age level in words ("block" means pricing stops until the rate is renewed). */

/** Stage counts in pipeline order (the API answers a map). */
const byStage = (map: Record<string, number | string>): [string, number][] =>
  STAGES.filter((stage) => stage.id in map).map((stage) => [stage.label, Number(map[stage.id])]);
/** The stage of each bar of byStage, in the same order, for a click. */
const stageIdsOf = (map: Record<string, number | string>) => STAGES.filter((stage) => stage.id in map).map((stage) => stage.id);
/** The keys of sortedEntries, in the same order, for a click. */
const sortedKeys = (map: Record<string, number>) => Object.entries(map).sort(([, a], [, b]) => b - a).map(([key]) => key);
const sortedEntries = (map: Record<string, number>, label = humanize): [string, number][] =>
  Object.entries(map)
    .sort(([, a], [, b]) => b - a)
    .map(([key, value]) => [label(key), value]);

function SalesSection({ board, picker }: { board: SalespersonBoard; picker?: ReactNode }) {
  const open = useOpenList();
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-light tracking-tight">{picker && board.name ? `${board.name}'s numbers` : "My numbers"}</h2>
        {picker}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={1} icon={Inbox} label="Waiting for me" value={board.waiting_for_me} />
        <StatCard index={2} icon={Clock} label="Average response" value={minutes(board.avg_response_minutes)} />
        <StatCard index={3} icon={Send} label="Quotes sent" value={board.quotes_sent} />
        <StatCard index={4} icon={Trophy} label="Deals won" value={board.deals_won} />
      </div>
      <BarList title="My open deals" entries={byStage(board.open_deals_by_stage)} index={5} onPick={(row) => open.byStage(stageIdsOf(board.open_deals_by_stage)[row])} />
    </>
  );
}

const openDealsOf = (row: SalespersonBoard) => Object.values(row.open_deals_by_stage).reduce((sum, count) => sum + count, 0);

/** One salesperson as a card on a phone, instead of a table that scrolls sideways. */
function SalespersonCard(row: SalespersonBoard) {
  return (
    <>
      <p className="font-medium">{row.name}</p>
      <p className="mt-1 text-xs text-neutral-500">
        {openDealsOf(row)} open · {row.waiting_for_me} waiting · {minutes(row.avg_response_minutes)} response · {row.quotes_sent} quotes · {row.deals_won} won
      </p>
    </>
  );
}

const SALES_COLUMNS: Column<SalespersonBoard>[] = [
  { label: "Salesperson", cell: (row) => row.name, width: "28%" },
  { label: "Open deals", cell: openDealsOf, width: "16%", alignRight: true },
  { label: "Waiting", cell: (row) => row.waiting_for_me, width: "14%", alignRight: true },
  { label: "Response", cell: (row) => minutes(row.avg_response_minutes), width: "14%", alignRight: true },
  { label: "Quotes sent", cell: (row) => row.quotes_sent, width: "14%", alignRight: true },
  { label: "Won", cell: (row) => row.deals_won, width: "14%", alignRight: true },
];


function ManagerSection({ board }: { board: ManagerBoard }) {
  const { data: summary } = useDashboardSummary(true);
  const open = useOpenList();
  return (
    <>
      <h2 className="pt-4 text-2xl font-light tracking-tight">Team</h2>
      {/* Three per row (nine cards = three full rows): wide enough for an amount like "AED 79,764.30". */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {summary && (
          <>
          {/* Full width on a phone, so the amount is never cut off. */}
          <div className="col-span-2 lg:col-span-1">
            <StatCard index={1} icon={Wallet} label="Open pipeline" value={aed(Number(summary.open_pipeline_aed))} />
          </div>
          <StatCard index={2} icon={FileClock} label="Approvals waiting" value={summary.approvals_pending} />
          <StatCard index={3} icon={AlarmClock} label="Approvals overdue" value={summary.approvals_overdue} />
          <StatCard index={4} icon={BotOff} label="AI paused" value={summary.ai_paused_deals} />
          <StatCard index={5} icon={ListTodo} label="Open tasks" value={summary.open_tasks} />
          </>
        )}
        <StatCard index={5} icon={Tag} label="Below-minimum requests" value={board.below_minimum_requests} />
        <StatCard index={6} icon={ShieldAlert} label="Missed time limits" value={board.sla_breaches} />
        <StatCard index={7} icon={BadgeCheck} label="Price list changes" value={board.price_list_changes} />
        <StatCard index={8} icon={BotOff} label="Opted out" value={board.opted_out} />
      </div>
      <DataTable rows={board.salespeople} columns={SALES_COLUMNS} rowKey={(row) => row.user_id} onRowClick={(row) => open.bySalesperson(row.user_id)} minWidth={640} emptyText="No salespeople" mobileCard={SalespersonCard} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {summary && <BarList title="Deals by stage (team)" entries={byStage(summary.deals_by_stage)} onPick={(row) => open.byStage(stageIdsOf(summary.deals_by_stage)[row])} />}
        <BarList title="Change requests" entries={sortedEntries(board.change_requests_by_type)} onPick={(row) => open.requestsOfType(sortedKeys(board.change_requests_by_type)[row])} />
        <BarList title="Why buyers opted out" entries={sortedEntries(board.opt_out_reasons)} />
      </div>
    </>
  );
}

const total = (map: Record<string, number>) => Object.values(map).reduce((sum, count) => sum + count, 0);

/**
 * MD view (usability review, 18 Dec) adds: deals in and won, escalated to the manager and the top 5 salespeople, from
 * the API; the sales insights the API doesn't have yet show with sample data only (MdInsights.tsx).
 */
function MdSection({ board, team }: { board: MdBoard; team: ManagerBoard | undefined }) {
  const { data: escalated } = useEscalatedCount(true);
  const open = useOpenList();
  return (
    <>
      <h2 className="pt-4 text-2xl font-light tracking-tight">Business</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* Every deal in the period sits in exactly one channel, so the channel counts add up to the deals that came in. */}
        <StatCard index={1} icon={Inbox} label="Deals in" value={total(board.deals_by_channel)} />
        <StatCard index={2} icon={BadgeCheck} label="Deals won" value={team ? team.salespeople.reduce((sum, row) => sum + row.deals_won, 0) : "—"} />
        <StatCard index={3} icon={Trophy} label="Win rate" value={percent(board.win_rate)} />
        <StatCard index={4} icon={Wallet} label="Pipeline" value={aed(Object.values(board.pipeline_aed_by_stage).reduce((sum, value) => sum + Number(value), 0))} />
        <StatCard index={5} icon={Percent} label="Average discount from list" value={percent(board.avg_discount_from_list)} />
        <StatCard index={6} icon={ShieldAlert} label="Waiting for takeover" value={board.takeover_queue.length} />
        <StatCard index={7} icon={Megaphone} label="Escalated to manager" value={escalated ?? "—"} />
      </div>
      {team && <TopSalespeople salespeople={team.salespeople} onPick={open.bySalesperson} />}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarList title="Pipeline by stage" entries={byStage(board.pipeline_aed_by_stage)} format={aed} isDark onPick={(row) => open.byStage(stageIdsOf(board.pipeline_aed_by_stage)[row])} />
        <BarList title="Top buyers" entries={board.top_buyers.map((buyer) => [String(buyer.name ?? buyer.company ?? "Buyer"), Number(buyer.value_aed ?? buyer.deals ?? 0)])} format={aed} onPick={(row) => open.byBuyer(String(board.top_buyers[row].name ?? board.top_buyers[row].company ?? ""))} />
        <BarList title="Deals by country" entries={sortedEntries(board.deals_by_country, countryName)} />
        <BarList title="Deals by category" entries={sortedEntries(board.deals_by_category)} />
        <BarList title="Deals by channel" entries={sortedEntries(board.deals_by_channel, channelLabel)} />
      </div>
      <SampleInsights />
    </>
  );
}

/** Quick periods, each ending today. */
const QUICK_PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

/** §21 dashboards: everyone sees their own numbers; the manager adds the team, the MD the business. */
function Dashboards({ today }: { today: number }) {
  const { role } = useSession();
  const [period, setPeriod] = useState<Period>(() => ({ from: isoDate(today - 30 * DAY), to: isoDate(today) }));
  const canSeeTeam = can(role, "SEE_MANAGER_BOARD");
  const [viewedUserId, setViewedUserId] = useState("");
  const sales = useSalespersonBoard(period, viewedUserId);
  const manager = useManagerBoard(period, can(role, "SEE_MANAGER_BOARD"));
  const md = useMdBoard(period, can(role, "SEE_MD_BOARD"));

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Personal Information">
        <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
          {QUICK_PERIODS.map(({ days, label }) => {
            const quick = { from: isoDate(today - days * DAY), to: isoDate(today) };
            const isOn = period.from === quick.from && period.to === quick.to;
            return (
              <button key={days} type="button" aria-pressed={isOn} onClick={() => setPeriod(quick)} className={`press h-10 rounded-full px-4 text-sm shadow-sm transition-colors ${isOn ? "bg-black font-medium text-white" : "glass text-neutral-600 hover-white"}`}>
                {label}
              </button>
            );
          })}
          <DateInput label="From" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={period.from} max={period.to} onChange={(from) => setPeriod((current) => ({ ...current, from }))} />
          <DateInput label="To" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={period.to} min={period.from} onChange={(to) => setPeriod((current) => ({ ...current, to }))} />
        </div>
      </PageHeader>
      {sales.error && !sales.data ? <ErrorState message={sales.error.message} /> : sales.data ? <SalesSection board={sales.data} picker={canSeeTeam ? <SalespersonPicker value={viewedUserId} onChange={setViewedUserId} emptyLabel="Me" /> : undefined} /> : <LoadingState />}
      {/* #257 (16 Dec): a refused board says why (e.g. 422 unknown_parameter names the parameter); a board the role
          may not see (403) is left out entirely (18 Dec) */}
      {can(role, "SEE_MANAGER_BOARD") && (manager.error && !manager.data ? manager.error.status !== 403 && <ErrorState message={manager.error.message} /> : manager.data ? <ManagerSection board={manager.data} /> : <LoadingState />)}
      {can(role, "SEE_MD_BOARD") && (md.error && !md.data ? md.error.status !== 403 && <ErrorState message={md.error.message} /> : md.data ? <MdSection board={md.data} team={manager.data} /> : <LoadingState />)}
    </div>
  );
}

/** Today comes from the browser (the page is pre-built without a clock), so the default period waits for it. */
export function DashboardsScreen() {
  const today = useNow(DAY);
  return today === null ? <LoadingState /> : <Dashboards today={today} />;
}

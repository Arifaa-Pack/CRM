"use client";

import { AlarmClock, BadgeCheck, BotOff, Clock, FileClock, Inbox, ListTodo, Megaphone, Send, ShieldAlert, Trophy } from "lucide-react";
import { useState } from "react";
import { can } from "@/config/roles";
import { type ManagerBoard, type MdBoard, type Period, type SalespersonBoard, useDashboardSummary, useEscalatedCount, useManagerBoard, useMdBoard, useSalespersonBoard } from "@/lib/api/admin";
import { channelLabel, countryName, humanize, localIsoDate } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useSession } from "@/store/session";
import { BarList } from "@/components/dashboards/BarList";
import { useOpenList } from "@/components/dashboards/useOpenList";
import { SampleInsights, TopSalespeople } from "@/components/dashboards/MdInsights";
import { DateInput } from "@/components/forms";
import { ErrorState, LoadingState, PageHeader, StatCard } from "@/components/ui";

const DAY = 86_400_000;
const isoDate = (ms: number) => localIsoDate(ms);
const minutes = (value: number | null) => (value === null ? "—" : value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`);
const sortedEntries = (map: Record<string, number>, label = humanize): [string, number][] =>
  Object.entries(map)
    .sort(([, a], [, b]) => b - a)
    .map(([key, value]) => [label(key), value]);

/** The signed-in person's numbers (no heading, no salesperson picker: team review, 19 Dec). */
function SalesSection({ board }: { board: SalespersonBoard }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={1} icon={Inbox} label="Waiting for me" value={board.waiting_for_me} />
        <StatCard index={2} icon={Clock} label="Average response" value={minutes(board.avg_response_minutes)} />
        <StatCard index={3} icon={Send} label="Quotes sent" value={board.quotes_sent} />
        <StatCard index={4} icon={Trophy} label="Deals won" value={board.deals_won} />
      </div>
    </>
  );
}

/** Team (19 Dec): the counts that need the manager's action; the rest was taken off at the team's request. */
function ManagerSection({ board }: { board: ManagerBoard }) {
  const { data: summary } = useDashboardSummary(true);
  return (
    <>
      <h2 className="pt-4 text-2xl font-light tracking-tight">Team</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {summary && (
          <>
            <StatCard index={1} icon={FileClock} label="Approvals waiting" value={summary.approvals_pending} />
            <StatCard index={2} icon={AlarmClock} label="Approvals overdue" value={summary.approvals_overdue} />
            <StatCard index={3} icon={BotOff} label="AI paused" value={summary.ai_paused_deals} />
            <StatCard index={4} icon={ListTodo} label="Open tasks" value={summary.open_tasks} />
          </>
        )}
        <StatCard index={5} icon={BotOff} label="Opted out" value={board.opted_out} />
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
        <StatCard index={3} icon={ShieldAlert} label="Waiting for takeover" value={board.takeover_queue.length} />
        <StatCard index={4} icon={Megaphone} label="Escalated to manager" value={escalated ?? "—"} />
      </div>
      {team && <TopSalespeople salespeople={team.salespeople} onPick={open.bySalesperson} />}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarList title="Deals by country" entries={sortedEntries(board.deals_by_country, countryName)} searchable />
        <BarList title="Deals by category" entries={sortedEntries(board.deals_by_category)} searchable />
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
  const sales = useSalespersonBoard(period);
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
      {sales.error && !sales.data ? <ErrorState message={sales.error.message} /> : sales.data ? <SalesSection board={sales.data} /> : <LoadingState />}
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

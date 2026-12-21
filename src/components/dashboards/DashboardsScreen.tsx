"use client";

import { AlarmClock, BadgeCheck, BotOff, FileClock, Inbox, ListTodo, type LucideIcon, Megaphone, Send, ShieldAlert, Trophy } from "lucide-react";
import { type ReactNode, useState } from "react";
import { can } from "@/config/roles";
import { type ManagerBoard, type MdBoard, type Period, type SalespersonBoard, useDashboardSummary, useEscalatedCount, useManagerBoard, useMdBoard, useSalespersonBoard } from "@/lib/api/admin";
import { channelLabel, countryName, humanize, localIsoDate } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useSession } from "@/store/session";
import { BarList } from "@/components/dashboards/BarList";
import { useOpenList } from "@/components/dashboards/useOpenList";
import { SampleInsights, TopSalespeople } from "@/components/dashboards/MdInsights";
import { DateInput } from "@/components/forms";
import { CAPS_LABEL, ErrorState, LoadingState, PageHeader, enterDelay } from "@/components/ui";

const DAY = 86_400_000;
const isoDate = (ms: number) => localIsoDate(ms);
const sortedEntries = (map: Record<string, number>, label = humanize): [string, number][] =>
  Object.entries(map)
    .sort(([, a], [, b]) => b - a)
    .map(([key, value]) => [label(key), value]);

/**
 * Team review (19 Dec): each section is its own card (like the Overview's Statistics card) across the full width, with
 * its numbers as tiles inside. The tiles of a card share its width equally (3, 4 or 5 to a row), so every card is
 * filled edge to edge, whatever its count, and all three cards line up on both sides.
 */
const TILES_PER_ROW: Record<number, string> = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" };

function StatGroup({ title, index, count, children }: { title?: string; index: number; count: number; children: ReactNode }) {
  return (
    <section className="animate-enter lift panel p-4" style={enterDelay(index)}>
      {title && <h2 className={`mb-3 px-1 ${CAPS_LABEL}`}>{title}</h2>}
      <div className={`grid grid-cols-2 gap-3 ${TILES_PER_ROW[count] ?? "lg:grid-cols-4"}`}>{children}</div>
    </section>
  );
}

function StatTile({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white px-3.5 py-3 shadow-sm">
      <span className="hidden size-9 shrink-0 place-items-center rounded-full border border-neutral-200 sm:grid">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className={`truncate ${CAPS_LABEL}`}>{label}</p>
        <p className="text-xl font-semibold tracking-tight tabular-nums">{value}</p>
      </div>
    </div>
  );
}

/** The signed-in person's numbers (no title, no salesperson picker: team review, 19 Dec). */
function SalesSection({ board }: { board: SalespersonBoard }) {
  return (
    <StatGroup index={1} count={3}>
      <StatTile icon={Inbox} label="Waiting for me" value={board.waiting_for_me} />
      <StatTile icon={Send} label="Quotes sent" value={board.quotes_sent} />
      <StatTile icon={Trophy} label="Deals won" value={board.deals_won} />
    </StatGroup>
  );
}

/** Team (19 Dec): the counts that need the manager's action; the rest was taken off at the team's request. */
function ManagerSection({ board }: { board: ManagerBoard }) {
  const { data: summary } = useDashboardSummary(true);
  return (
    <StatGroup title="Team" index={2} count={5}>
      {summary && (
        <>
          <StatTile icon={FileClock} label="Approvals waiting" value={summary.approvals_pending} />
          <StatTile icon={AlarmClock} label="Approvals overdue" value={summary.approvals_overdue} />
          <StatTile icon={BotOff} label="AI paused" value={summary.ai_paused_deals} />
          <StatTile icon={ListTodo} label="Open tasks" value={summary.open_tasks} />
        </>
      )}
      <StatTile icon={BotOff} label="Opted out" value={board.opted_out} />
    </StatGroup>
  );
}

const total = (map: Record<string, number>) => Object.values(map).reduce((sum, count) => sum + count, 0);

/**
 * MD view (usability review, 18 Dec) adds: deals in and won, escalated to the manager and the top 5 salespeople, from
 * the API; the sales insights the API doesn't have yet show with sample data only (MdInsights.tsx).
 */
function MdNumbers({ board, team }: { board: MdBoard; team: ManagerBoard | undefined }) {
  const { data: escalated } = useEscalatedCount(true);
  return (
    <StatGroup title="Business" index={3} count={4}>
      {/* Every deal in the period sits in exactly one channel, so the channel counts add up to the deals that came in. */}
      <StatTile icon={Inbox} label="Deals in" value={total(board.deals_by_channel)} />
      <StatTile icon={BadgeCheck} label="Deals won" value={team ? team.salespeople.reduce((sum, row) => sum + row.deals_won, 0) : "—"} />
      <StatTile icon={ShieldAlert} label="Waiting for takeover" value={board.takeover_queue.length} />
      <StatTile icon={Megaphone} label="Escalated to manager" value={escalated ?? "—"} />
    </StatGroup>
  );
}

/** Under the three number cards: the top salespeople, the deals by country, category and channel, and the insights. */
function MdLists({ board, team }: { board: MdBoard; team: ManagerBoard | undefined }) {
  const open = useOpenList();
  return (
    <>
      <TopSalespeople salespeople={team?.salespeople ?? []} onPick={open.bySalesperson} />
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
      {/* Mine, Team and Business: one full-width card each (team review, 19 Dec). */}
      {sales.error && !sales.data ? <ErrorState message={sales.error.message} status={sales.error.status} /> : sales.data ? <SalesSection board={sales.data} /> : <LoadingState />}
      {/* #257 (16 Dec): a refused board says why (e.g. 422 unknown_parameter names the parameter); a board the role
          may not see (403) is left out entirely (18 Dec) */}
      {can(role, "SEE_MANAGER_BOARD") && (manager.error && !manager.data ? manager.error.status !== 403 && <ErrorState message={manager.error.message} /> : manager.data ? <ManagerSection board={manager.data} /> : <LoadingState />)}
      {can(role, "SEE_MD_BOARD") && (md.error && !md.data ? md.error.status !== 403 && <ErrorState message={md.error.message} /> : md.data ? <MdNumbers board={md.data} team={manager.data} /> : <LoadingState />)}
      {can(role, "SEE_MD_BOARD") && md.data && <MdLists board={md.data} team={manager.data} />}
    </div>
  );
}

/** Today comes from the browser (the page is pre-built without a clock), so the default period waits for it. */
export function DashboardsScreen() {
  const today = useNow(DAY);
  return today === null ? <LoadingState /> : <Dashboards today={today} />;
}

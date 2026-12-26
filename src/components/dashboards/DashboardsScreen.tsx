"use client";

import { AlarmClock, BadgeCheck, BotOff, FileClock, Inbox, ListTodo, type LucideIcon, Megaphone, Send, ShieldAlert, Trophy } from "lucide-react";
import { type ReactNode, useState } from "react";
import { type ManagerBoard, type MdBoard, type Period, type SalespersonBoard, useDashboardSummary, useEscalatedCount, useManagerBoard, useMdBoard, useSalespersonBoard } from "@/lib/api/admin";
import { channelLabel, countryName, humanize, localIsoDate } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { BarList } from "@/components/dashboards/BarList";
import { useOpenList } from "@/components/dashboards/useOpenList";
import { SampleInsights, TopSalespeople } from "@/components/dashboards/MdInsights";
import { useUrlTab } from "@/hooks/useRemembered";
import { PhoneTabBar } from "@/components/PhoneTabBar";
import { DateInput } from "@/components/forms";
import { CAPS_LABEL, ErrorState, PageHeader, enterDelay } from "@/components/ui";
import { PageLoading } from "@/components/PageSpinner";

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
const TILES_PER_ROW: Record<number, string> = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-2 xl:grid-cols-4", 5: "lg:grid-cols-3 xl:grid-cols-5" };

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
        {/* On a phone the label wraps instead of being cut ("Approvals wa…"). */}
        <p className={`wrap-break-word sm:max-lg:truncate ${CAPS_LABEL}`}>{label}</p>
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

/** Phone and tablet (team review, 22 Dec): the page in parts, one shown at a time, picked from chips. */
const PARTS = [
  { id: "numbers", label: "Numbers" },
  { id: "salespeople", label: "Salespeople" },
  { id: "deals", label: "Deals" },
  { id: "insights", label: "Insights" },
  { id: "peak", label: "Peak times" },
] as const;
type Part = (typeof PARTS)[number]["id"];
/** Hidden below a laptop unless it is the chosen part. */
const phoneOnly = (part: Part, shown: Part) => (part === shown ? "" : "max-lg:hidden");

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
function MdLists({ board, team, part }: { board: MdBoard; team: ManagerBoard | undefined; part: Part }) {
  const open = useOpenList();
  return (
    <>
      <div className={phoneOnly("salespeople", part)}>
        <TopSalespeople salespeople={team?.salespeople ?? []} onPick={open.bySalesperson} />
      </div>
      <div className={`grid grid-cols-1 gap-4 lg:grid-cols-2 ${phoneOnly("deals", part)}`}>
        <BarList title="Deals by country" entries={sortedEntries(board.deals_by_country, countryName)} searchable />
        <BarList title="Deals by category" entries={sortedEntries(board.deals_by_category)} searchable />
        <BarList title="Deals by channel" entries={sortedEntries(board.deals_by_channel, channelLabel)} />
      </div>
      <SampleInsights phonePart={part === "insights" || part === "peak" ? part : "none"} />
    </>
  );
}

/** §21 dashboards: everyone sees their own numbers; the manager adds the team, the MD the business. */
function Dashboards({ today }: { today: number }) {
  const [period, setPeriod] = useState<Period>(() => ({ from: isoDate(today - 30 * DAY), to: isoDate(today) }));
  const sales = useSalespersonBoard(period);
  // Every role asks; the backend decides. A board the role may not see (403) is left out: the top card is enough
  // (team review, 21 Dec).
  const manager = useManagerBoard(period, true);
  const md = useMdBoard(period, true);
  // Only the MD board has more than the numbers, so the chips show only with it.
  const [part, setPart] = useUrlTab<Part>("part", "numbers", PARTS.map((item) => item.id));
  const shownPart: Part = md.data ? part : "numbers";
  // Team (23 Dec): one spinner until every board has answered, not grey boxes per section.
  const isLoading = [sales, manager, md].some((board) => !board.data && !board.error);

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Personal Information">
        <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
          <DateInput label="From" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={period.from} max={period.to} onChange={(from) => setPeriod((current) => ({ ...current, from }))} />
          <DateInput label="To" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={period.to} min={period.from} onChange={(to) => setPeriod((current) => ({ ...current, to }))} />
        </div>
      </PageHeader>
      {/* The same tab bar as Settings (team review, 22 Dec). */}
      {isLoading ? (
        <PageLoading />
      ) : (
      <>
      {md.data && <PhoneTabBar tabs={[...PARTS]} value={part} onChange={setPart} label="Part of the page" />}
      {/* Mine, Team and Business: one full-width card each (team review, 19 Dec). */}
      <div className={`space-y-4 md:space-y-5 ${phoneOnly("numbers", shownPart)}`}>
      {sales.error && !sales.data ? <ErrorState message={sales.error.message} /> : sales.data ? <SalesSection board={sales.data} /> : null}
      {/* #257 (16 Dec): a refused board says why (422 names the parameter); one the role may not see (403) is left out. */}
      {manager.error && !manager.data ? manager.error.status !== 403 && <ErrorState message={manager.error.message} /> : manager.data ? <ManagerSection board={manager.data} /> : null}
      {md.error && !md.data ? md.error.status !== 403 && <ErrorState message={md.error.message} /> : md.data ? <MdNumbers board={md.data} team={manager.data} /> : null}
      </div>
      {md.data && <MdLists board={md.data} team={manager.data} part={shownPart} />}
      </>
      )}
    </div>
  );
}

/** Today comes from the browser (the page is pre-built without a clock), so the default period waits for it. */
export function DashboardsScreen() {
  const today = useNow(DAY);
  return today === null ? <PageLoading /> : <Dashboards today={today} />;
}

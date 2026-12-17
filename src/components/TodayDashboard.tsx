"use client";

import { AlarmClock, CalendarClock, Inbox, UserRound } from "lucide-react";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { STAGES, isClosedStage } from "@/config/stages";
import { useSalespersonBoard } from "@/lib/api/admin";
import { type Deal, type InboxItem, useDeals, useInbox } from "@/lib/api/crm";
import { inboxTabLabel, inboxTabOf } from "@/lib/api/tasks";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { type ChartPoint, ColumnChart, DonutChart, LineChart } from "@/components/charts/OverviewCharts";
import { FollowUpsPanel, groupFollowUps } from "@/components/FollowUpsPanel";
import { EmptyRow, InboxRow, Panel } from "@/components/lists";
import { ErrorState, LoadingState, StatCard, enterDelay } from "@/components/ui";

const LIST_LIMIT = 6;
const DAY = 24 * 60 * 60 * 1000;
/** The backend's default period (no dates sent), the same numbers as "My numbers" on the Dashboards page. */
const DEFAULT_PERIOD = { from: "", to: "" };

const minutes = (value: number | null | undefined) => (value == null ? "—" : value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`);

function greetingFor(now: number): string {
  const hour = new Date(now).getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function SectionTitle({ children }: { children: string }) {
  return <h2 className="animate-enter pt-1 text-lg font-medium tracking-tight">{children}</h2>;
}

function ChartCard({ title, index, children }: { title: string; index: number; children: ReactNode }) {
  return (
    // One fixed height for every chart card, so the four cards of Statistics and Analytics match.
    <section className="animate-enter lift panel flex h-64 flex-col p-5" style={enterDelay(index)}>
      <h3 className="mb-3 text-sm font-medium text-neutral-600">{title}</h3>
      <div className="flex min-h-0 flex-1 flex-col justify-center">{children}</div>
    </section>
  );
}

/** Deals touched on each of the last seven days (by their last update), oldest first. */
function activityByDay(deals: Deal[], now: number): ChartPoint[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const start = today.getTime() - (6 - index) * DAY;
    const value = deals.filter((deal) => {
      const at = new Date(deal.updated_at).getTime();
      return at >= start && at < start + DAY;
    }).length;
    return { label: index === 6 ? "Today" : new Date(start).toLocaleDateString("en-GB", { weekday: "short" }), value };
  });
}

/** What is waiting for this person, most urgent first (the same order as the Inbox page). */
function InboxPanel({ items: unsorted, now }: { items: InboxItem[]; now: number }) {
  const items = [...unsorted].sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.due_at ?? "~").localeCompare(b.due_at ?? "~"));
  return (
    <Panel title="Waiting for you" count={items.length} index={10}>
      <ul className="space-y-2 px-4 pb-4">
        <AnimatePresence initial={false}>
          {items.slice(0, LIST_LIMIT).map((item) => (
            <InboxRow key={`${item.kind}-${item.ref_id}`} item={item} now={now} />
          ))}
        </AnimatePresence>
      </ul>
      {items.length > LIST_LIMIT && (
        <Link href="/inbox" className="press mx-6 mb-5 inline-block rounded-full px-3 py-1.5 text-xs font-medium text-neutral-500 hover:bg-black/5 hover:text-black">
          Show all {items.length}
        </Link>
      )}
      {items.length === 0 && <EmptyRow text="Nothing waiting" />}
    </Panel>
  );
}

/** Overview (bugs 17, 19, 23): four key numbers, then statistics, analytics and graphs as charts, then the two lists that need action. */
export function TodayDashboard() {
  const { data: deals, error } = useDeals();
  const { data: inbox } = useInbox();
  const { data: board } = useSalespersonBoard(DEFAULT_PERIOD);
  const { user } = useSession();
  const { nameOf } = useStaffNames();
  const now = useNow();

  if (error && !deals) return <ErrorState message={error.message} />;
  if (!deals || !inbox || now === null) return <LoadingState />;

  const openDeals = deals.filter((deal) => !isClosedStage(deal.stage));
  const followUps = groupFollowUps(deals, now);
  const firstName = user?.full_name.split(" ")[0];
  const won = deals.filter((deal) => deal.stage === "WON").length;
  const lost = deals.filter((deal) => deal.stage === "LOST").length;
  const winRate = won + lost > 0 ? `${Math.round((won / (won + lost)) * 100)}%` : "—";
  const byStage = STAGES.filter((stage) => !isClosedStage(stage.id)).map((stage) => ({ label: stage.label, value: openDeals.filter((deal) => deal.stage === stage.id).length }));
  const inboxTabs = [...new Set(inbox.map((item) => inboxTabOf(item.kind)))];
  const byInboxType = inboxTabs.map((tab) => ({ label: inboxTabLabel(tab), value: inbox.filter((item) => inboxTabOf(item.kind) === tab).length })).sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-4 md:space-y-5">
      <h1 className="animate-enter text-4xl font-light tracking-tight md:text-5xl">
        {greetingFor(now)}
        {firstName ? `, ${firstName}` : ""}
      </h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={1} icon={Inbox} label="Waiting for you" value={inbox.length} />
        <StatCard index={2} icon={AlarmClock} label="Overdue" value={inbox.filter((item) => item.overdue).length} />
        <StatCard index={3} icon={CalendarClock} label="Follow-ups today" value={followUps.today.length} />
        <StatCard index={4} icon={UserRound} label="Human takeover" value={openDeals.filter((deal) => !deal.ai_enabled).length} />
      </div>

      <SectionTitle>Statistics</SectionTitle>
      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <ChartCard title="Open deals by stage" index={5}>
          <ColumnChart points={byStage} label="Open deals by stage" />
        </ChartCard>
        <ChartCard title="Inbox by type" index={6}>
          {byInboxType.length > 0 ? <DonutChart points={byInboxType} centerLabel="waiting" /> : <p className="text-sm text-neutral-500">Nothing waiting</p>}
        </ChartCard>
      </div>

      <SectionTitle>Analytics</SectionTitle>
      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <ChartCard title="Deal results" index={7}>
          <DonutChart
            points={[
              { label: "Won", value: won },
              { label: "Lost", value: lost },
              { label: "Open", value: openDeals.length },
            ]}
            centerValue={winRate}
            centerLabel="win rate"
          />
        </ChartCard>
        <ChartCard title="Quotes and wins" index={8}>
          <ColumnChart
            points={[
              { label: "Quotes sent", value: board?.quotes_sent ?? 0 },
              { label: "Deals won", value: board?.deals_won ?? 0 },
            ]}
            label="Quotes sent and deals won"
          />
          <p className="mt-2 text-sm text-neutral-500">
            Average response <span className="font-semibold text-black">{minutes(board?.avg_response_minutes)}</span>
          </p>
        </ChartCard>
      </div>

      <SectionTitle>Graphs</SectionTitle>
      <ChartCard title="Deal activity, last 7 days" index={9}>
        <LineChart points={activityByDay(deals, now)} label="Deals updated on each of the last 7 days" />
      </ChartCard>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2 lg:items-start">
        <InboxPanel items={inbox} now={now} />
        <FollowUpsPanel deals={deals} now={now} ownerName={nameOf} index={11} />
      </div>
    </div>
  );
}

"use client";

import { Activity, AlarmClock, BarChart3, CalendarClock, Inbox, type LucideIcon, PieChart, Trophy, UserRound } from "lucide-react";
import { type ReactNode, useState } from "react";
import { STAGES, isClosedStage } from "@/config/stages";
import { useSalespersonBoard } from "@/lib/api/admin";
import { type Deal, type InboxItem, useDeals, useInbox } from "@/lib/api/crm";
import { inboxCompanyOf, inboxKindLabel, inboxTabLabel, inboxTabOf } from "@/lib/api/tasks";
import { localIsoDate, personName } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { type ChartPoint, ColumnChart, DonutChart, LineChart } from "@/components/charts/OverviewCharts";
import { FollowUpsPanel, groupFollowUps } from "@/components/FollowUpsPanel";
import { DUE_OPTIONS, type Due, byDueLatestFirst, dueGroupOf, inboxColumns, inboxKey, inboxPhoneDetails } from "@/components/InboxTable";
import { Dropdown } from "@/components/Dropdown";
import { DataTable, SearchBox } from "@/components/DataTable";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageTitle } from "@/components/PageTitle";
import { CAPS_LABEL, ErrorState, LoadingState, StatCard, enterDelay } from "@/components/ui";

const LIST_LIMIT = 6;
const FILTER_CLASS = "glass h-9 rounded-full px-4 text-xs font-semibold tracking-wide shadow-sm outline-none hover-white focus:border-black";
const DAY = 24 * 60 * 60 * 1000;
/** The sales numbers are for the last 30 days, said on the card (the dashboard API takes the dates). */
const PERIOD_DAYS = 30;
const isoDay = (ms: number) => localIsoDate(ms);
/** Short stage names, so every bar's label fits a small card. */
const SHORT_STAGE: Record<string, string> = { NEW: "New", QUALIFIED: "Qualified", QUOTATION: "Quote", NEGOTIATION: "Negotiation", READY_TO_CLOSE: "Ready" };

const minutes = (value: number | null | undefined) => (value == null ? "—" : value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`);

function greetingFor(now: number): string {
  const hour = new Date(now).getHours();
  return hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
}

/** A chart in a card with its heading inside (usability review, 18 Dec): the part (Statistics, Analytics, Graphs) as a
 *  small bold label, then the icon and a lighter title. One fixed height, so the cards match. */
function ChartCard({ part, title, icon: Icon, index, children }: { part: string; title: string; icon: LucideIcon; index: number; children: ReactNode }) {
  return (
    <section className="animate-enter lift panel flex h-56 flex-col p-5" style={enterDelay(index)}>
      <header className="mb-3">
        {/* Usability review (18 Dec): the part's name stands out, its title is lighter, no extra explaining line. */}
        <p className={CAPS_LABEL}>{part}</p>
        <h3 className="mt-1 flex items-center gap-2 text-sm font-normal text-neutral-600">
          <Icon className="size-4 text-neutral-500" /> {title}
        </h3>
      </header>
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

/**
 * What is waiting for this person, most urgent first: the same table as the Inbox (team review, 19 Dec), the six most
 * urgent here and the rest on the Inbox page. A row opens its deal.
 */
function InboxPanel({ items: unsorted, now, deals, refusedReason }: { items: InboxItem[]; now: number; deals: Deal[]; refusedReason?: string }) {
  const router = useRouter();
  // Team review (19 Dec): filter by type and by when it is due, like the Inbox.
  const [type, setType] = useState("");
  const [due, setDue] = useState<Due>("");
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const types = [...new Set(unsorted.map((item) => item.kind))];
  const buyerOf = (item: InboxItem) => {
    const deal = deals.find((each) => each.id === item.deal_id);
    return deal && (deal.buyer_identified ? deal.buyer_name || undefined : "Website visitor");
  };
  const items = unsorted
    .filter((item) => (!type || item.kind === type) && (!due || dueGroupOf(item, now) === due))
    .filter((item) => !needle || `${item.title} ${item.title_en ?? ""} ${item.deal_number} ${buyerOf(item) ?? ""} ${inboxKindLabel(item.kind)}`.toLowerCase().includes(needle))
    .sort(byDueLatestFirst);
  return (
    <DataTable
      rows={items}
      columns={inboxColumns(now, buyerOf)}
      rowKey={inboxKey}
      onRowClick={(item) => router.push(`/deals/${item.deal_id}`)}
      minWidth={620}
      // Team (24 Dec): page tabs (1 2 3) under the list, six at a time, instead of "See all".
      pageSize={LIST_LIMIT}
      // A role refused the inbox keeps the same card, with the backend's reason inside ("requires role manager", 21 Dec).
      emptyText={refusedReason ? "Couldn't load this" : type || due || needle ? "Nothing matches" : "Nothing waiting"}
      emptyDetail={refusedReason}
      header={
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={CAPS_LABEL}>Waiting for you · {items.length}</h2>
          {/* Phone and tablet (team review, 22 Dec): the heading, a search box and the list; the filters are on the Inbox page. */}
          <div className="hidden flex-wrap items-center gap-2 lg:flex">
            <SearchBox value={search} onChange={setSearch} placeholder="Search" small />
            <Dropdown label="Type" value={type} options={[{ value: "", label: "All types" }, ...types.map((kind) => ({ value: kind, label: inboxKindLabel(kind) }))]} onChange={setType} className={`${FILTER_CLASS} ${type ? "text-black" : "text-neutral-600"}`} />
            <Dropdown label="Due" value={due} options={DUE_OPTIONS} onChange={(next) => setDue(next as Due)} className={`${FILTER_CLASS} ${due ? "text-black" : "text-neutral-600"}`} />
            <Link href="/inbox" className={`${FILTER_CLASS} press inline-flex shrink-0 items-center text-neutral-600 hover:text-black`}>
              View all
            </Link>
          </div>
          <div className="w-full lg:hidden">
            <SearchBox value={search} onChange={setSearch} placeholder="Search" small keepOnPhone />
          </div>
        </header>
      }
      // Phone and tablet (team review, 22/23 Dec): the company name and what the task is; a tap opens it under the row.
      mobileCard={(item) => (
        <>
          <p className="text-sm font-semibold wrap-break-word capitalize">{inboxCompanyOf(item) ?? buyerOf(item) ?? item.deal_number}</p>
          <p className="mt-0.5 truncate text-xs text-neutral-600">{inboxKindLabel(item.kind)}</p>
        </>
      )}
      phoneDetails={(item) => inboxPhoneDetails(item, now, buyerOf(item))}
    />
  );
}

/** Overview (bugs 17, 19, 23): four key numbers, then statistics, analytics and graphs as charts (each card names its part), then the two lists that need action. */
export function TodayDashboard() {
  const { data: deals, error } = useDeals();
  // A role refused the inbox (the admin: "requires role manager") still gets the page, with zero counts; the
  // Waiting for you card shows the reason instead of "nothing waiting" (21 Dec).
  const { data: loadedInbox, error: inboxError } = useInbox();
  const inbox = loadedInbox ?? (inboxError ? [] : undefined);
  // The day comes from the browser (the page is pre-built without a clock, so reading Date.now() here broke the
  // prerender); it changes once a day, so the request (and its cache key) stays the same while the page is open.
  const today = useNow(DAY);
  const period = today === null ? null : { from: isoDay(today - PERIOD_DAYS * DAY), to: isoDay(today) };
  const { user } = useSession();
  const { data: board, error: boardError } = useSalespersonBoard(period);
  const { nameOf, isReady: areNamesReady } = useStaffNames();
  const now = useNow();

  if (error && !deals) return <ErrorState message={error.message} />;
  // Team (24 Dec): the spinner until every call of the page has answered (deals, inbox, sales numbers, names), so the
  // page shows once, complete, not in pieces.
  const isBoardReady = board !== undefined || boardError !== undefined;
  if (!deals || !inbox || now === null || !user || !isBoardReady || !areNamesReady) return <LoadingState />;

  const openDeals = deals.filter((deal) => !isClosedStage(deal.stage));
  const followUps = groupFollowUps(deals, now);
  const firstName = user && personName(user.full_name).split(" ")[0];
  const won = deals.filter((deal) => deal.stage === "WON").length;
  const lost = deals.filter((deal) => deal.stage === "LOST").length;
  const winRate = won + lost > 0 ? `${Math.round((won / (won + lost)) * 100)}%` : "—";
  const byStage = STAGES.filter((stage) => !isClosedStage(stage.id)).map((stage) => ({ label: SHORT_STAGE[stage.id] ?? stage.label, value: openDeals.filter((deal) => deal.stage === stage.id).length }));
  const inboxTabs = [...new Set(inbox.map((item) => inboxTabOf(item.kind)))];
  const byInboxType = inboxTabs.map((tab) => ({ label: inboxTabLabel(tab), value: inbox.filter((item) => inboxTabOf(item.kind) === tab).length })).sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-4 md:space-y-5">
      <PageTitle>
        {greetingFor(now)}
        {firstName ? `, ${firstName}` : ""}
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* Each number opens its work. "Inbox overdue" is the Inbox's overdue items, apart from the overdue follow-ups below. */}
        <StatCard index={1} icon={Inbox} label="Waiting for you" value={inbox.length} href="/inbox" />
        <StatCard index={2} icon={AlarmClock} label="Inbox overdue" value={inbox.filter((item) => item.overdue).length} href="/inbox" />
        <StatCard index={3} icon={CalendarClock} label="Follow-ups today" value={followUps.today.length} href="/pipeline" />
        <StatCard index={4} icon={UserRound} label="Human takeover" value={openDeals.filter((deal) => !deal.ai_enabled).length} href="/pipeline" />
      </div>

      {/* One screen, like the reference (usability review, 18 Dec): the four charts in one row of small cards, then the two lists. */}
      {/* The four charts in one row of small cards from a laptop up (xl); two by two on a tablet, one on a phone. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 xl:grid-cols-4">
        <ChartCard part="Statistics" icon={BarChart3} title="Open deals by stage" index={5}>
          <ColumnChart points={byStage} label="Open deals by stage" />
        </ChartCard>
        <ChartCard part="Analytics" icon={Trophy} title="Deal results" index={6}>
          <DonutChart
            points={[
              { label: "Won", value: won },
              { label: "Lost", value: lost },
              { label: "Open", value: openDeals.length },
            ]}
            centerValue={winRate}
            centerLabel="win rate"
          />
          {/* Won and lost come from the deals above; only the quotes and the reply time come from the sales numbers (last 30 days). */}
          <p className="mt-2 truncate text-xs font-semibold text-black">
            Quotes sent {board?.quotes_sent ?? "—"} · Response {minutes(board?.avg_response_minutes)} <span className="font-normal text-neutral-500">· 30 days</span>
          </p>
        </ChartCard>
        <ChartCard part="Graphs" icon={Activity} title="Last updated, 7 days" index={7}>
          <LineChart points={activityByDay(deals, now)} label="Deals updated on each of the last 7 days" />
        </ChartCard>
        <ChartCard part="Statistics" icon={PieChart} title="Inbox by type" index={8}>
          {byInboxType.length > 0 ? <DonutChart points={byInboxType} centerLabel="waiting" /> : <p className="text-sm text-neutral-500">Nothing waiting</p>}
        </ChartCard>
      </div>

      {/* grid-cols-1 (not the default auto column): on a phone a long line can't make the cards wider than the screen. */}
      {/* Team (26 Dec, iPad Pro 1024 px): side by side only from a wide laptop; below that the table gets the full width. */}
      <div className="grid grid-cols-1 gap-4 md:gap-5 xl:grid-cols-3">
        <div className="lg:h-96 xl:col-span-2">
          <InboxPanel items={inbox} now={now} deals={deals} refusedReason={!loadedInbox ? inboxError?.message : undefined} />
        </div>
        <div className="lg:h-96">
          <FollowUpsPanel deals={deals} now={now} ownerName={nameOf} index={10} />
        </div>
      </div>
    </div>
  );
}

"use client";

import { AlarmClock, BotOff, CalendarClock } from "lucide-react";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { STAGES, isClosedStage } from "@/config/stages";
import { type Deal, type InboxItem, moveDeal, useDeals, useInbox } from "@/lib/api/crm";
import { formatRelative } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { StageChart } from "@/components/charts/StageChart";
import { FollowUpsPanel, groupFollowUps } from "@/components/FollowUpsPanel";
import { DealRow, EmptyRow, InboxRow, Panel } from "@/components/lists";
import { ErrorState, LoadingState, enterDelay } from "@/components/ui";

const LIST_LIMIT = 6;

function greetingFor(now: number): string {
  const hour = new Date(now).getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** The three numbers worth a glance, in one compact strip (each one is shown nowhere else on the page). */
function SummaryStrip({ stats }: { stats: { icon: LucideIcon; label: string; value: number; href?: string }[] }) {
  return (
    <section className="animate-enter panel grid grid-cols-3 divide-x divide-dashed divide-neutral-200 px-2 py-3 sm:px-4" style={enterDelay(1)}>
      {stats.map(({ icon: Icon, label, value, href }) => {
        const content = (
          <>
            <Icon className="hidden size-4 shrink-0 text-neutral-500 sm:block" />
            <div className="min-w-0">
              <p className="text-xs leading-tight text-neutral-500">{label}</p>
              <p className="text-xl font-semibold tracking-tight tabular-nums">
                <AnimatedNumber value={value} />
              </p>
            </div>
          </>
        );
        const className = "flex min-w-0 items-end gap-3 px-3 sm:px-5";
        return href ? (
          <Link key={label} href={href} className={`${className} press rounded-2xl py-1 hover:bg-black/5`}>
            {content}
          </Link>
        ) : (
          <div key={label} className={className}>
            {content}
          </div>
        );
      })}
    </section>
  );
}

/** Approvals, change requests, below-minimum alerts and buyer messages waiting for this person (§20.2). */
function InboxPanel({ items: unsorted, now }: { items: InboxItem[]; now: number }) {
  // The same order as the Inbox page: overdue first, then by due time, so the first six are the most urgent.
  const items = [...unsorted].sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.due_at ?? "~").localeCompare(b.due_at ?? "~"));
  return (
    <Panel title="Waiting for you" count={items.length} index={4}>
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

function NewDealsPanel({ deals, now }: { deals: Deal[]; now: number }) {
  return (
    <Panel title="New deals" count={deals.length} index={6}>
      <ul className="space-y-2 px-4 pb-4">
        <AnimatePresence initial={false}>
          {deals.slice(0, LIST_LIMIT).map((deal) => (
            <DealRow
              key={deal.id}
              href={`/deals/${deal.id}`}
              title={deal.number}
              // Only the exception is worth a line: most new deals have the AI talking to the buyer.
              detail={deal.ai_enabled ? undefined : "AI paused"}
              trailing={formatRelative(deal.updated_at, now)}
              action={{ label: "Qualify", onClick: () => void moveDeal(deal, "QUALIFIED") }}
            />
          ))}
        </AnimatePresence>
      </ul>
      {deals.length === 0 && <EmptyRow text="No new deals" />}
    </Panel>
  );
}

export function TodayDashboard() {
  const { data: deals, error } = useDeals();
  const { data: inbox } = useInbox();
  const { user } = useSession();
  const { nameOf } = useStaffNames();
  const now = useNow();

  if (error && !deals) return <ErrorState message={error.message} />;
  if (!deals || !inbox || now === null) return <LoadingState />;

  const openDeals = deals.filter((deal) => !isClosedStage(deal.stage));
  const newDeals = deals.filter((deal) => deal.stage === "NEW").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const followUps = groupFollowUps(deals, now);
  const firstName = user?.full_name.split(" ")[0];
  const stageCounts = STAGES.filter((stage) => !isClosedStage(stage.id)).map((stage) => ({ label: stage.label, count: openDeals.filter((deal) => deal.stage === stage.id).length }));

  return (
    <div className="space-y-4 md:space-y-5">
      <h1 className="animate-enter text-4xl font-light tracking-tight md:text-5xl">
        {greetingFor(now)}
        {firstName ? `, ${firstName}` : ""}
      </h1>

      <SummaryStrip
        stats={[
          // Named by where they come from: the Inbox's overdue items, and today's follow-ups listed below.
          { icon: AlarmClock, label: "Overdue in inbox", value: inbox.filter((item) => item.overdue).length, href: "/inbox" },
          { icon: CalendarClock, label: "Follow-ups today", value: followUps.today.length },
          { icon: BotOff, label: "AI paused", value: openDeals.filter((deal) => !deal.ai_enabled).length },
        ]}
      />

      {/* Two independent columns on a laptop, so a short panel never leaves a gap under it. On a phone the
          columns dissolve ("contents") and the order puts what needs action first. */}
      <div className="flex flex-col gap-4 md:gap-5 lg:grid lg:grid-cols-3 lg:items-start">
        <div className="contents lg:col-span-2 lg:flex lg:flex-col lg:gap-5">
          <div className="order-1 lg:order-none">
            <FollowUpsPanel deals={deals} now={now} ownerName={nameOf} index={3} />
          </div>
          <div className="order-3 lg:order-none">
            <NewDealsPanel deals={newDeals} now={now} />
          </div>
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <div className="order-2 lg:order-none">
            <InboxPanel items={inbox} now={now} />
          </div>
          <section className="animate-enter lift panel-dark order-4 p-6 lg:order-none" style={enterDelay(7)}>
            <StageChart stages={stageCounts} />
          </section>
        </div>
      </div>
    </div>
  );
}

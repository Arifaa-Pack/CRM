"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { STAGES } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import { type DealDetail, type TimelineEvent, addDealNote, fetchTimelinePage, useTimeline } from "@/lib/api/crm";
import { channelLabel, humanize } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { CAPS_LABEL, Section } from "@/components/ui";

const DAY = 86_400_000;
const LOCALE = "en-AE";

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(LOCALE, { hour: "numeric", minute: "2-digit" });
const dayKey = (iso: string) => new Date(iso).toDateString();

/** "Today", "Yesterday" or "18 Nov", like a chat's date chips. */
function dayLabel(iso: string, now: number | null) {
  if (now !== null) {
    if (dayKey(iso) === new Date(now).toDateString()) return "Today";
    if (dayKey(iso) === new Date(now - DAY).toDateString()) return "Yesterday";
  }
  return new Date(iso).toLocaleDateString(LOCALE, { day: "numeric", month: "short" });
}

/**
 * Messages (WhatsApp, email, calls) are bubbles; everything else (approvals, stage moves) is a small note.
 * 19 Dec walk-through (2.4): a line with direction "internal" (an opt-out, a change-request or negotiation note, an
 * agreement, a handoff, a staff note) reached nobody, so it is never drawn as a message, even when it names a channel.
 */
const isMessage = (event: TimelineEvent) => event.direction !== "internal" && (event.kind === "message" || event.channel !== null);
const isFromBuyer = (event: TimelineEvent) => event.direction === "in" || event.actor_type === "buyer";

/** Team review (18 Dec, item 68): show everything or one channel (Messages / Updates taken off, 19 Dec). */
const BASE_FILTERS = [{ id: "all", label: "All" }];
const matchesFilter = (event: TimelineEvent, filter: string) => filter === "all" || event.channel === filter;

/**
 * The stage a note moved the deal to, read from its words ("Moved to negotiation", "stage: QUOTATION → NEGOTIATION"):
 * the timeline has no stage field. The last stage named wins, as it is the one moved to.
 */
function stageMovedTo(event: TimelineEvent): DealStage | null {
  if (isMessage(event) || !/moved|stage|→/i.test(event.summary)) return null;
  let found: { stage: DealStage; at: number } | null = null;
  for (const { id, label } of STAGES) {
    for (const word of new Set([label, id.replaceAll("_", " "), id])) {
      const matches = [...event.summary.matchAll(new RegExp(`\\b${word}\\b`, "gi"))];
      const at = matches.at(-1)?.index ?? -1;
      if (at >= 0 && (!found || at > found.at)) found = { stage: id, at };
    }
  }
  return found?.stage ?? null;
}

/** Where each stage starts in the chat: the deal is New from its first entry, then each move marks its stage once. */
function stageStarts(history: TimelineEvent[]): Map<DealStage, number> {
  const starts = new Map<DealStage, number>();
  if (history[0]) starts.set("NEW", history[0].id);
  for (const event of history) {
    const stage = stageMovedTo(event);
    if (stage && !starts.has(stage)) starts.set(stage, event.id);
  }
  return starts;
}

/**
 * §20.4 the deal's history as a chat: the buyer on the left, the AI and staff on the right, oldest at the top.
 * Usability review (18 Dec): the stages above it jump to where each one started, and the chat opens full screen.
 */
export function ActivityChat({ deal, className }: { deal: DealDetail; className?: string }) {
  const { data: page } = useTimeline(deal.id);
  // Older pages, loaded with "Load older" (team review, 18 Dec, item 67); undefined until the first is asked for.
  const [older, setOlder] = useState<{ items: TimelineEvent[]; cursor: string | null } | undefined>(undefined);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [filter, setFilter] = useState("all");
  const olderCursor = older ? older.cursor : (page?.next_cursor ?? null);
  const loadOlder = async () => {
    if (!olderCursor) return;
    setIsLoadingOlder(true);
    try {
      const next = await fetchTimelinePage(deal.id, olderCursor);
      setOlder((current) => ({ items: [...(current?.items ?? []), ...next.items], cursor: next.next_cursor ?? null }));
    } finally {
      setIsLoadingOlder(false);
    }
  };
  const newestIds = new Set(page?.items.map((event) => event.id));
  const events = page && [...page.items, ...(older?.items ?? []).filter((event) => !newestIds.has(event.id))];
  const { nameOf } = useStaffNames();
  const now = useNow();
  const scroller = useRef<HTMLDivElement>(null);
  const fullView = useRef<HTMLDivElement>(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const [flashId, setFlashId] = useState<number | null>(null);
  const minimize = useCallback(() => setIsMaximized(false), []);
  useDismiss(fullView, isMaximized, minimize);

  // The API answers newest first; a chat reads oldest first.
  const allHistory = [...(events ?? [])].reverse();
  const channels = [...new Set(allHistory.map((event) => event.channel).filter((channel): channel is string => Boolean(channel)))];
  const filters = [...BASE_FILTERS, ...(channels.length > 1 ? channels.map((channel) => ({ id: channel, label: channelLabel(channel) })) : [])];
  const history = allHistory.filter((event) => matchesFilter(event, filter));
  const newestId = history.at(-1)?.id;
  const starts = stageStarts(history);
  const stageAt = new Map([...starts].map(([stage, id]) => [id, stage]));
  const shownStages = STAGES.filter((stage) => stage.id !== "LOST" || starts.has("LOST") || deal.stage === "LOST");

  // Open at the latest message (also when the full view opens), and follow new ones as they arrive.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [newestId, isMaximized]);

  // Team review (19 Dec): the stage picked stays outlined (no timer) until another stage is picked.
  const jumpTo = (stage: DealStage) => {
    const id = starts.get(stage);
    const target = scroller.current?.querySelector<HTMLElement>(`[data-event="${id}"]`);
    if (!scroller.current || !target) return;
    scroller.current.scrollTo({ top: target.offsetTop - 8, behavior: "smooth" });
    setFlashId(id ?? null);
  };

  const senderOf = (event: TimelineEvent) => {
    // BE-29 (19 Dec): the backend names the staff member (actor_name); the staff list is the fallback.
    if (event.actor_type === "staff") return event.actor_name ?? nameOf(event.actor_id);
    if (isFromBuyer(event)) return deal.contact.full_name ?? "Buyer";
    return event.actor_type === "ai" ? "AI" : humanize(event.actor_type);
  };

  const sizeButton = (
    <button
      type="button"
      onClick={() => setIsMaximized((value) => !value)}
      aria-label={isMaximized ? "Minimize" : "Maximize"}
      title={isMaximized ? "Minimize" : "Maximize"}
      className="press -my-1.5 grid size-8 shrink-0 place-items-center rounded-full text-black hover:bg-black/5"
    >
      {isMaximized ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
    </button>
  );

  // Stages not in the chat yet are greyed; the deal's stage now is filled black.
  const stageBar = history.length > 0 && (
    <div className="mb-3 flex shrink-0 flex-wrap gap-1.5" aria-label="Jump to a stage">
      {shownStages.map(({ id, label }) => {
        const isReached = starts.has(id);
        const isCurrent = deal.stage === id;
        return (
          <button
            key={id}
            type="button"
            disabled={!isReached}
            onClick={() => jumpTo(id)}
            className={`press rounded-full border px-3 py-1 text-xs font-semibold tracking-wide transition-colors disabled:cursor-default ${
              isCurrent ? "border-black bg-black text-white" : isReached ? "border-neutral-300 bg-white text-black hover:border-black" : "border-neutral-200 text-neutral-400"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  // Only "All" left (one channel): no chips at all.
  const filterBar = allHistory.length > 0 && filters.length > 1 && (
    <div className="mb-3 flex shrink-0 flex-wrap gap-1.5" aria-label="Show">
      {filters.map((item) => (
        <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)} className={`press rounded-full px-3 py-1 text-xs font-semibold transition-colors ${filter === item.id ? "bg-black text-white" : "bg-black/5 text-black hover:bg-black/10"}`}>
          {item.label}
        </button>
      ))}
    </div>
  );

  const chat = (
    <>
      {!events && <div className="h-24 animate-pulse rounded-2xl bg-neutral-100" />}
      {events?.length === 0 && <p className="text-sm text-neutral-400">No activity yet</p>}
      {filterBar}
      {stageBar}
      {allHistory.length > 0 && history.length === 0 && <p className="text-sm text-neutral-400">Nothing of this kind{olderCursor ? " yet: try Load older activity" : ""}</p>}
      {(history.length > 0 || (allHistory.length > 0 && olderCursor)) && (
        <div
          ref={scroller}
          className={`scroll-thin relative min-h-0 flex-1 space-y-2 overflow-y-auto rounded-3xl bg-black/[0.035] p-3 ${isMaximized ? "" : "max-h-[30rem] lg:max-h-none"}`}
        >
          {olderCursor && (
            <button type="button" disabled={isLoadingOlder} onClick={() => void loadOlder()} className="press mx-auto block rounded-full bg-white px-4 py-1.5 text-xs font-semibold shadow-sm hover:bg-neutral-100 disabled:opacity-50">
              {isLoadingOlder ? "Loading…" : "Load older activity"}
            </button>
          )}
          {history.map((event, index) => {
            const isNewDay = index === 0 || dayKey(history[index - 1].at) !== dayKey(event.at);
            const fromBuyer = isFromBuyer(event);
            const startsStage = stageAt.get(event.id);
            return (
              <div key={event.id} data-event={event.id} className={`space-y-2 rounded-2xl transition-shadow duration-500 ${flashId === event.id ? "ring-2 ring-black ring-offset-4 ring-offset-neutral-100" : ""}`}>
                {isNewDay && (
                  <p className="mx-auto w-fit rounded-full bg-white px-3 py-1 text-[11px] font-medium text-neutral-500 shadow-sm">{dayLabel(event.at, now)}</p>
                )}
                {startsStage && (
                  <p className="flex items-center gap-2 py-1 text-[10px] font-bold tracking-wide text-black uppercase">
                    <span className="h-px flex-1 bg-neutral-300" />
                    {STAGES.find((stage) => stage.id === startsStage)?.label}
                    <span className="h-px flex-1 bg-neutral-300" />
                  </p>
                )}
                {isMessage(event) ? (
                  <div className={`flex ${fromBuyer ? "justify-start" : "justify-end"}`}>
                    <div
                      className={`max-w-[85%] px-3.5 py-2 text-sm shadow-sm transition-transform duration-300 hover:-translate-y-0.5 ${
                        fromBuyer ? "rounded-2xl rounded-tl-md bg-white text-black" : "rounded-2xl rounded-tr-md bg-black text-white"
                      }`}
                    >
                      <p className={`text-[11px] font-semibold ${fromBuyer ? "text-neutral-500" : "text-neutral-400"}`}>
                        {senderOf(event)}
                        {event.channel && <span className="font-normal"> · {channelLabel(event.channel)}</span>}
                      </p>
                      <p className="mt-0.5 leading-snug whitespace-pre-line wrap-anywhere">{event.summary}</p>
                      {/* #323 (16 Dec): a line not in English gets its English translation (null for an English line, or
                          for a few seconds while the AI writes it): both are shown, the English marked. */}
                      {event.summary_en && (
                        <p className={`mt-1.5 border-t pt-1.5 leading-snug whitespace-pre-line wrap-anywhere ${fromBuyer ? "border-neutral-200 text-neutral-600" : "border-white/20 text-neutral-300"}`}>
                          <span className="mr-1 text-[10px] font-semibold tracking-wide uppercase">Translated</span>
                          {event.summary_en}
                        </p>
                      )}
                      <p className={`mt-1 text-right text-[10px] ${fromBuyer ? "text-neutral-500" : "text-neutral-400"}`}>{timeOf(event.at)}</p>
                    </div>
                  </div>
                ) : (
                  <p className="mx-auto w-fit max-w-[90%] rounded-2xl bg-white/70 px-3 py-1.5 text-center text-[11px] text-neutral-600">
                    {/* BE-29: a staff note keeps its own words (and capitals) after "Note by <name>:" */}
                    {event.kind === "note" ? (
                      <>
                        <span className="font-semibold text-black">Note by {senderOf(event)}:</span> <span className="whitespace-pre-line">{event.summary}</span> · {timeOf(event.at)}
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-black">{senderOf(event)}</span> {event.summary.charAt(0).toLowerCase() + event.summary.slice(1)} · {timeOf(event.at)}
                        {event.channel && <span> · {channelLabel(event.channel)}</span>}
                      </>
                    )}
                    {/* #182: "Probably Fatima ...": the saved buyer it points to, one click away */}
                    {event.ref_type === "contact" && event.ref_id && (
                      <Link href={`/contacts?contact=${event.ref_id}`} className="ml-1 font-semibold text-black underline underline-offset-2">
                        Open the saved buyer
                      </Link>
                    )}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <Section title="Activity" action={sizeButton} index={5} className={className}>
      {isMaximized ? <p className="text-sm text-neutral-500">Open in full screen</p> : chat}
      <NoteBox dealId={deal.id} />
      {/* Full screen on every device; drawn on the page body so the glass cards (backdrop-filter) can't trap it.
          A tap outside, Escape or the minimize button closes it. */}
      {isMaximized &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex bg-black/25 p-2 backdrop-blur-[2px] sm:p-4 md:p-6">
            <div ref={fullView} role="dialog" aria-label="Activity" className="animate-enter mx-auto flex w-full max-w-5xl flex-col rounded-[1.75rem] bg-white p-4 shadow-2xl sm:p-5">
              <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
                <h2 className={CAPS_LABEL}>Activity</h2>
                {sizeButton}
              </div>
              {chat}
            </div>
          </div>,
          document.body,
        )}
    </Section>
  );
}

/** BE-29 (19 Dec): a note for the team on this deal; never sent to the buyer, never read by the AI. */
function NoteBox({ dealId }: { dealId: string }) {
  const [text, setText] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const save = async () => {
    if (!text.trim()) return;
    setIsSaving(true);
    try {
      if (await addDealNote(dealId, text.trim())) setText("");
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <form
      className="mt-3 flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label className="min-w-0 flex-1">
        <span className="sr-only">Note for the team</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={4000}
          rows={1}
          placeholder="Note for the team (the buyer never sees it)"
          className="glass block max-h-40 min-h-10 w-full resize-y rounded-2xl px-4 py-2.5 text-sm outline-none"
        />
      </label>
      <button type="submit" disabled={isSaving || !text.trim()} className="press h-10 shrink-0 rounded-full bg-black px-4 text-sm font-medium text-white disabled:opacity-40">
        {isSaving ? "Saving…" : "Add note"}
      </button>
    </form>
  );
}

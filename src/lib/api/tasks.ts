"use client";

/** CRM-04 (WP-E8): inbox tasks a person closes by hand when the work is done. */
import { api, unwrap } from "./client";
import { runAction } from "./crm";
import { revalidate } from "./use-api";
import { showToast } from "@/components/Toaster";
import { capitalize, humanize } from "@/lib/format";

/** The kinds closed by hand, by name; every other inbox item closes itself when its work is done (approve, answer, …). */
export const TASK_LABEL: Record<string, string> = {
  phone_unreached: "Buyer not reached",
  optout_review: "Stop to review",
  tell_buyer_decline: "Tell the buyer: declined",
  lost_proposal: "Lost proposal",
  final_quote_needed: "Final quote needed",
};

export const isClosableTask = (kind: string) => kind in TASK_LABEL;

/** Team names for inbox types that are not hand-closed tasks (bugs 11–13), so they stay out of TASK_LABEL. */
const INBOX_KIND_LABEL: Record<string, string> = {
  pricing_needed: "Pricing approvals",
  ai_review: "Mismatch",
  approval: "Quote approval",
};

/** Bug 14: final quotes are listed under Pricing approvals, so the two share one tab. */
export const inboxTabOf = (kind: string) => (kind === "final_quote_needed" ? "pricing_needed" : kind);

/** A buyer waiting for a price: the team's most important item, shown as an alert and listed first (usability review, 18 Dec). */
export const isPricingNeeded = (kind: string) => kind === "pricing_needed";

/** Pricing needed first, then overdue, then by due time (no deadline last). */
export const byAttention = (a: { kind: string; overdue: boolean; due_at: string | null }, b: typeof a) =>
  Number(isPricingNeeded(b.kind)) - Number(isPricingNeeded(a.kind)) || Number(b.overdue) - Number(a.overdue) || (a.due_at ?? "~").localeCompare(b.due_at ?? "~");

/** The name shown for an inbox type, on the tabs and the rows. */
export const inboxKindLabel = (kind: string) => INBOX_KIND_LABEL[kind] ?? TASK_LABEL[kind] ?? humanize(kind);
/** The tab name: team names as given, other types in the plural ("Change requests"). */
/** The company a task is about: its title starts "FreshBox Meals: …" (an inbox item has no company field). */
export const inboxCompanyOf = (item: { title: string }) => {
  const cut = item.title.indexOf(": ");
  return cut > 0 ? capitalize(item.title.slice(0, cut)) : undefined;
};

export const inboxTabLabel = (kind: string) => INBOX_KIND_LABEL[kind] ?? TASK_LABEL[kind] ?? (humanize(kind).endsWith("s") ? humanize(kind) : `${humanize(kind)}s`);

export function markTaskDone(taskId: string) {
  return runAction(async () => unwrap(await api.POST("/v1/tasks/{task_id}/done", { params: { path: { task_id: taskId } } })), "Task done", ["inbox", "dashboards"]);
}

/**
 * Team review (18 Dec): Mark done for several tasks at once. The API closes one task per call (BE-32 asks for one
 * call), so each is sent on its own; one toast says how many were done and how many were not.
 */
export async function markTasksDone(taskIds: string[]) {
  const results = await Promise.allSettled(taskIds.map(async (taskId) => unwrap(await api.POST("/v1/tasks/{task_id}/done", { params: { path: { task_id: taskId } } }))));
  const failed = results.filter((result) => result.status === "rejected").length;
  const done = taskIds.length - failed;
  showToast(failed ? `${done} done · ${failed} could not be marked done` : `${done} ${done === 1 ? "task" : "tasks"} done`);
  revalidate("inbox", "dashboards");
}

"use client";

/** CRM-04 (WP-E8): inbox tasks a person closes by hand when the work is done. */
import { api, unwrap } from "./client";
import { runAction } from "./crm";
import { humanize } from "@/lib/format";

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
  approval: "Date approval",
};

/** Bug 14: final quotes are listed under Pricing approvals, so the two share one tab. */
export const inboxTabOf = (kind: string) => (kind === "final_quote_needed" ? "pricing_needed" : kind);

/** The name shown for an inbox type, on the tabs and the rows. */
export const inboxKindLabel = (kind: string) => INBOX_KIND_LABEL[kind] ?? TASK_LABEL[kind] ?? humanize(kind);
/** The tab name: team names as given, other types in the plural ("Change requests"). */
export const inboxTabLabel = (kind: string) => INBOX_KIND_LABEL[kind] ?? TASK_LABEL[kind] ?? (humanize(kind).endsWith("s") ? humanize(kind) : `${humanize(kind)}s`);

export function markTaskDone(taskId: string) {
  return runAction(async () => unwrap(await api.POST("/v1/tasks/{task_id}/done", { params: { path: { task_id: taskId } } })), "Task done", ["inbox", "dashboards"]);
}

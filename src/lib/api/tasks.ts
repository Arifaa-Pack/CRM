"use client";

/** CRM-04 (WP-E8): inbox tasks a person closes by hand when the work is done. */
import { api, unwrap } from "./client";
import { runAction } from "./crm";

/** The kinds closed by hand, by name; every other inbox item closes itself when its work is done (approve, answer, …). */
export const TASK_LABEL: Record<string, string> = {
  phone_unreached: "Buyer not reached",
  optout_review: "Stop to review",
  tell_buyer_decline: "Tell the buyer: declined",
  lost_proposal: "Lost proposal",
  final_quote_needed: "Final quote needed",
};

export const isClosableTask = (kind: string) => kind in TASK_LABEL;

export function markTaskDone(taskId: string) {
  return runAction(async () => unwrap(await api.POST("/v1/tasks/{task_id}/done", { params: { path: { task_id: taskId } } })), "Task done", ["inbox", "dashboards"]);
}

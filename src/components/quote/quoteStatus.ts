import type { QuoteVersion } from "@/lib/api/crm";
import { channelLabel, formatDateTime, humanize } from "@/lib/format";

/** #218 / #214 (16 Dec): "Approved by Sara · 16 Dec, 14:05 · “note”" (the approver's name, never an id); null before a decision. */
export function decisionText(version: QuoteVersion): string | null {
  const approval = version.approval;
  if (!approval?.decided_at) return null;
  return `${humanize(approval.status)} by ${approval.decided_by_name ?? "a staff member"} · ${formatDateTime(approval.decided_at)}${approval.decision_note ? ` · “${approval.decision_note}”` : ""}`;
}

/** #218 / #148: "Sent 16 Dec, 14:05 on WhatsApp and Email" (the same quotation can go here and by email); null until sent. */
export function sentText(version: QuoteVersion): string | null {
  if (!version.sent_at) return null;
  const channels = (version.sent_channels ?? []).map(channelLabel);
  return `Sent ${formatDateTime(version.sent_at)}${channels.length ? ` on ${channels.join(" and ")}` : ""}`;
}

/** #322: the transport line the salesperson adds on "Revise quote" (`line_type` freight). */
export const isFreight = (line: QuoteVersion["lines"][number]) => line.line_type === "freight";

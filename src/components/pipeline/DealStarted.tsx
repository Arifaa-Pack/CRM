"use client";

import { useDealStartedAt } from "@/lib/api/crm";
import { formatDate } from "@/lib/format";

/** "12 Dec" (with the year when it isn't this year): the deal's started date, beside its number (usability review, 18 Dec). */
export function DealStarted({ dealId, prefix = "", className = "font-medium" }: { dealId: string; prefix?: string; className?: string }) {
  const { data: startedAt } = useDealStartedAt(dealId);
  if (!startedAt) return null;
  const date = new Date(startedAt);
  const isThisYear = date.getFullYear() === new Date().getFullYear();
  return (
    <span className={`whitespace-nowrap text-neutral-500 ${className}`} title={`Created ${formatDate(startedAt)}`}>
      {prefix}
      {isThisYear ? date.toLocaleDateString("en-AE", { day: "numeric", month: "short" }) : formatDate(startedAt)}
    </span>
  );
}

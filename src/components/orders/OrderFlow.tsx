"use client";

/** The order's steps (§15.3): progress, the latest date with its label, and moving it on with a confirmation. */
import { useState } from "react";
import { type Order, type OrderStatus, updateOrderStatus } from "@/lib/api/deal-work";
import { formatDate } from "@/lib/format";
import { DatePicker } from "@/components/DatePicker";
import { INPUT } from "@/components/forms";
import { Button } from "@/components/ui";

// "in_production" is where an order starts; the API only lets you move it to the later steps (OrderStatus).
const STEPS: { status: string; label: string }[] = [
  { status: "in_production", label: "In production" },
  { status: "ready", label: "Ready" },
  { status: "shipped", label: "Shipped" },
  { status: "delivered", label: "Delivered" },
];

/** The step after each status; the last step and a cancelled order have none. */
export const NEXT_STATUS: Record<string, OrderStatus | undefined> = { in_production: "ready", ready: "shipped", shipped: "delivered" };

const stepLabel = (status: string) => STEPS.find((step) => step.status === status)?.label ?? "Cancelled";

/** “In production since 27 Nov”, “Shipped on 28 Nov”: the date the current step began. */
export function statusLine(order: Order): string {
  const dated: Record<string, [string, string | null]> = {
    in_production: ["In production since", order.production_started_on],
    ready: ["Ready since", order.ready_on],
    shipped: ["Shipped on", order.shipped_on],
    delivered: ["Delivered on", order.delivered_on],
  };
  const [words, date] = dated[order.status] ?? [stepLabel(order.status), null];
  return date ? `${words} ${formatDate(date)}` : stepLabel(order.status);
}

/** Four steps as a bar; a cancelled order shows the word instead. */
export function OrderProgress({ order }: { order: Order }) {
  const reached = STEPS.findIndex((step) => step.status === order.status);
  if (reached < 0) return <p className="text-sm font-medium">Cancelled</p>;
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label={`Order step: ${stepLabel(order.status)}`}>
      {STEPS.map((step, index) => (
        <li key={step.status} className="min-w-0">
          <span className={`block h-1.5 rounded-full ${index <= reached ? "bg-black" : "bg-neutral-200"}`} />
          <span className={`mt-1.5 block text-[11px] leading-tight ${index === reached ? "font-semibold text-black" : "text-neutral-500"}`}>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The next step, asked first: the buyer may get an update and the step can't be undone from here. Marking Shipped
 * asks for the tracking number; the date is optional (empty = today).
 */
export function OrderNextStep({ order, canCancel }: { order: Order; canCancel: boolean }) {
  const next = NEXT_STATUS[order.status];
  const [asking, setAsking] = useState<OrderStatus | null>(null);
  const [trackingRef, setTrackingRef] = useState("");
  const [onDate, setOnDate] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  if (!next && !canCancel) return null;

  const confirm = async () => {
    if (!asking) return;
    setIsBusy(true);
    const done = await updateOrderStatus(order, asking, asking === "shipped" ? trackingRef.trim() : undefined, onDate);
    setIsBusy(false);
    if (done) setAsking(null);
  };

  if (!asking) {
    return (
      <div className="flex flex-wrap justify-end gap-2">
        {canCancel && order.status !== "delivered" && order.status !== "cancelled" && (
          <Button variant="secondary" className="h-9 px-4" onClick={() => setAsking("cancelled")}>
            Cancel order
          </Button>
        )}
        {next && (
          <Button className="h-9 px-4" onClick={() => setAsking(next)}>
            Mark {stepLabel(next).toLowerCase()}
          </Button>
        )}
      </div>
    );
  }

  const isCancel = asking === "cancelled";
  return (
    <div className="animate-enter w-full space-y-3 rounded-3xl border border-black p-4" role="alertdialog" aria-label="Confirm order step">
      <p className="text-sm font-semibold">{isCancel ? `Cancel order ${order.number}?` : `Mark ${order.number} as ${stepLabel(asking)}?`}</p>
      <p className="text-xs text-neutral-500">The buyer may get an update. This can&apos;t be undone here.</p>
      {/* The wrappers set the widths: INPUT is w-full, so a width on the box itself is overridden. */}
      <div className="flex flex-wrap gap-2">
        {asking === "shipped" && (
          <span className="w-56 max-w-full">
            <input value={trackingRef} onChange={(event) => setTrackingRef(event.target.value)} placeholder="Tracking number" aria-label="Tracking number" autoFocus className={INPUT} />
          </span>
        )}
        <span className="w-48 max-w-full" title="Leave empty for today">
          <DatePicker value={onDate} onChange={setOnDate} label="On date (empty = today)" placeholder="Today" className={INPUT} />
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="h-9 px-4" disabled={isBusy} onClick={() => void confirm()}>
          {isBusy ? "Saving…" : isCancel ? "Cancel order" : `Mark ${stepLabel(asking).toLowerCase()}`}
        </Button>
        <Button variant="secondary" className="h-9 px-4" disabled={isBusy} onClick={() => setAsking(null)}>
          Go back
        </Button>
      </div>
    </div>
  );
}

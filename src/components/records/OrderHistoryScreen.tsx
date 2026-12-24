"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { type InboxItem, useDeal, useDeals, useMovedInbox } from "@/lib/api/crm";
import type { Order } from "@/lib/api/deal-work";
import { useOrders } from "@/lib/api/records";
import { formatDate } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useNow } from "@/hooks/useNow";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { ActivityChat } from "@/components/deal/ActivityChat";
import { InboxRow } from "@/components/lists";
import { ErrorState, LoadingState, Section } from "@/components/ui";

import { InlineLoading } from "@/components/PageSpinner";
/** One delivered order: its details, the inbox items that moved here, and every message of its deal. */
function OrderHistoryPanel({ order, dealNumber, movedItems, onClose }: { order: Order; dealNumber: string | undefined; movedItems: InboxItem[]; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDismiss(panelRef, true, onClose);
  const { data: deal } = useDeal(order.deal_id);
  const now = useNow();

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
      <div ref={panelRef} role="dialog" aria-label={`Order ${order.number}`} className="animate-enter scroll-thin h-full w-full max-w-2xl space-y-6 overflow-y-auto bg-neutral-50 p-5 shadow-2xl md:rounded-l-[2rem] md:p-7">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-light tracking-tight">{order.number}</h2>
            <p className="mt-1 text-sm text-neutral-500">
              {dealNumber ?? "Deal"} · delivered {order.delivered_on ? formatDate(order.delivered_on) : "—"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Link href={`/deals/${order.deal_id}`} className="press flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-600 hover-white hover:text-black">
              Open deal <ArrowRight className="size-3.5" />
            </Link>
            <button onClick={onClose} aria-label="Close" className="press grid size-9 place-items-center rounded-full hover-white">
              <X className="size-4" />
            </button>
          </div>
        </header>
        {movedItems.length > 0 && now !== null && (
          <Section title={`Moved from the Inbox (${movedItems.length})`} index={1}>
            <ul className="space-y-2">
              {movedItems.map((item) => (
                <InboxRow key={`${item.kind}-${item.ref_id}`} item={item} now={now} />
              ))}
            </ul>
          </Section>
        )}
        {deal ? <ActivityChat deal={deal} /> : <InlineLoading />}
      </div>
    </div>
  );
}

/** Bug 16: orders whose flow is complete (delivered), each with its deal's full message history. A tab of the Inbox page. */
export function OrderHistoryList() {
  const { data: orders, error } = useOrders("delivered");
  const { data: deals } = useDeals();
  const { data: moved } = useMovedInbox();
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  if (error && !orders) return <ErrorState message={error.message} />;
  if (!orders) return <LoadingState />;

  const dealNumberOf = (order: Order) => deals?.find((deal) => deal.id === order.deal_id)?.number;
  const movedOf = (order: Order) => moved?.filter((item) => item.deal_id === order.deal_id) ?? [];
  const needle = search.trim().toLowerCase();
  const shown = orders.filter((order) => !needle || `${order.number} ${dealNumberOf(order) ?? ""}`.toLowerCase().includes(needle));
  const openOrder = orders.find((order) => order.id === openId);

  const columns: Column<Order>[] = [
    { label: "Order", cell: (order) => order.number, sub: (order) => dealNumberOf(order), width: "35%" },
    { label: "Delivered", cell: (order) => (order.delivered_on ? formatDate(order.delivered_on) : "—"), width: "25%" },
    { label: "From inbox", cell: (order) => movedOf(order).length || "—", width: "20%" },
    { label: "Ordered", cell: (order) => formatDate(order.created_at), width: "20%" },
  ];

  return (
    <>
      <div className="mb-4">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
      </div>
      <DataTable phoneSearch={{ value: search, onChange: setSearch }}
        rows={shown}
        columns={columns}
        rowKey={(order) => order.id}
        activeKey={openId}
        onRowClick={(order) => setOpenId(order.id)}
        emptyText="No delivered orders yet"
        phoneOpenLabel="Open order"
        mobileCard={(order) => (
          <>
            <p className="text-sm font-semibold">{order.number}</p>
            <p className="text-xs text-neutral-500">
              {[dealNumberOf(order), order.delivered_on && `Delivered ${formatDate(order.delivered_on)}`].filter(Boolean).join(" · ")}
            </p>
          </>
        )}
      />
      {openOrder && <OrderHistoryPanel order={openOrder} dealNumber={dealNumberOf(openOrder)} movedItems={movedOf(openOrder)} onClose={() => setOpenId(null)} />}
    </>
  );
}

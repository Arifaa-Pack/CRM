"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { can } from "@/config/roles";
import { useDeals } from "@/lib/api/crm";
import type { Order } from "@/lib/api/deal-work";
import { useOrders } from "@/lib/api/records";
import { formatCount, formatDate, formatMoney } from "@/lib/format";
import { useSession } from "@/store/session";
import { SearchBox } from "@/components/DataTable";
import { ExportButtons } from "@/components/ExportButtons";
import { OrderNextStep, OrderProgress, statusLine } from "@/components/orders/OrderFlow";
import { ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";
import { Pagination, usePaging } from "@/components/Pagination";

const FILTERS = [
  { id: "", label: "All" },
  { id: "in_production", label: "In production" },
  { id: "ready", label: "Ready" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
] as const;

type Filter = (typeof FILTERS)[number]["id"];

/** One order as a card (the same on a phone): number, deal, progress, the dated status, tracking and the next step. */
function OrderCard({ order, dealNumber, buyerName, canUpdate, canCancel }: { order: Order; dealNumber: string | undefined; buyerName: string | undefined; canUpdate: boolean; canCancel: boolean }) {
  return (
    <li className="animate-enter panel space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {/* Team review (18 Dec): the buyer first, then the order and deal numbers. */}
          <p className="text-base font-semibold">{buyerName ?? order.number}</p>
          <p className="text-xs text-neutral-500">
            {[buyerName && order.number, dealNumber].filter(Boolean).join(" · ") || "Deal"} · ordered {formatDate(order.created_at)}
          </p>
          {/* BE-07 (19 Dec): what was ordered, how much and for what value, and when the buyer may order again */}
          {order.product && (
            <p className="mt-1 text-sm">
              {order.product}
              {order.more_lines > 0 && <span className="text-neutral-500"> + {order.more_lines} more</span>}
              {order.quantity && <span className="text-neutral-500"> · {formatCount(order.quantity)} {order.unit ?? ""}</span>}
              {order.value && <span className="font-medium"> · {formatMoney(order.value, order.currency ?? "AED")}</span>}
            </p>
          )}
          {order.expected_reorder_date && <p className="text-xs text-neutral-500">Expected reorder {formatDate(order.expected_reorder_date)}</p>}
        </div>
        <Link href={`/deals/${order.deal_id}`} className="press flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-600 hover-white hover:text-black">
          Open deal <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <OrderProgress order={order} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="text-sm">
          <p className="font-medium">{statusLine(order)}</p>
          <p className="text-xs text-neutral-500">Tracking: {order.tracking_ref ?? "not added yet"}</p>
        </div>
        {canUpdate && <OrderNextStep order={order} canCancel={canCancel} />}
      </div>
    </li>
  );
}

/** §20.9 orders, newest first (a salesperson sees their own deals' orders), moved along by the deal's salesperson, manager or MD. */
export function OrdersScreen() {
  const { role } = useSession();
  const [status, setStatus] = useUrlTab<Filter>("tab", "", FILTERS.map((filter) => filter.id));
  const [search, setSearch] = useState("");
  const { data: orders, error } = useOrders(status);
  // Every order once, for the counts on the tabs (the list itself is filtered by the backend).
  const { data: allOrders } = useOrders("");
  const { data: deals } = useDeals();
  const canUpdate = can(role, "UPDATE_ORDERS");
  const canCancel = can(role, "CANCEL_ORDERS");
  const dealOf = (order: Order) => deals?.find((deal) => deal.id === order.deal_id);
  const dealNumberOf = (order: Order) => dealOf(order)?.number;
  // BE-07 (19 Dec): the order names its buyer and company itself; the deal list is the fallback
  const buyerOf = (order: Order) => {
    if (order.buyer_name) return order.company_name ? `${order.buyer_name} · ${order.company_name}` : order.buyer_name;
    const deal = dealOf(order);
    return deal && (deal.buyer_identified ? deal.buyer_name || undefined : "Website visitor");
  };
  const needle = search.trim().toLowerCase();
  const shown = orders?.filter((order) => !needle || `${order.number} ${dealNumberOf(order) ?? ""} ${buyerOf(order) ?? ""} ${order.product ?? ""}`.toLowerCase().includes(needle)) ?? [];
  const paging = usePaging(shown);

  const tabs = FILTERS.map((filter) => {
    const count = allOrders?.filter((order) => !filter.id || order.status === filter.id).length;
    // Same style as the Inbox and Requests tabs: "All (1)", "Ready (0)".
    return { id: filter.id, label: count === undefined ? filter.label : `${filter.label} (${count})` };
  });

  return (
    <>
      <PageHeader title="Orders">
        <ExportButtons entity="orders" />
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl options={tabs} value={status} onChange={setStatus} label="Status" />
        </div>
      </div>
      {error && !orders ? (
        <ErrorState message={error.message} />
      ) : !orders ? (
        <LoadingState />
      ) : orders.length > 0 && shown.length === 0 ? (
        <div className="animate-enter panel py-14 text-center">
          <p className="font-medium">No order matches your search</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="animate-enter panel py-14 text-center">
          <p className="font-medium">{status ? `No ${FILTERS.find((filter) => filter.id === status)?.label.toLowerCase()} orders` : "No orders yet"}</p>
          <p className="mt-1 text-sm text-neutral-500">{status ? "Orders show here when they reach this step." : "Orders appear when a deal is marked Won."}</p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {paging.pageItems.map((order) => (
              <OrderCard key={order.id} order={order} dealNumber={dealNumberOf(order)} buyerName={buyerOf(order)} canUpdate={canUpdate} canCancel={canCancel} />
            ))}
          </ul>
          <Pagination {...paging} />
        </>
      )}
    </>
  );
}

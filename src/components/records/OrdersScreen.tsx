"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { can } from "@/config/roles";
import { useDeals } from "@/lib/api/crm";
import type { Order } from "@/lib/api/deal-work";
import { useOrders } from "@/lib/api/records";
import { formatDate, humanize } from "@/lib/format";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { SideDrawer } from "@/components/SideDrawer";
import { ExportButtons, ExportIconMenu } from "@/components/ExportButtons";
import { FiltersButton } from "@/components/pipeline/PipelineToolbar";
import { OrderNextStep, OrderProgress, statusLine } from "@/components/orders/OrderFlow";
import { ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";

const FILTERS = [
  { id: "", label: "All" },
  { id: "in_production", label: "In production" },
  { id: "ready", label: "Ready" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
] as const;

type Filter = (typeof FILTERS)[number]["id"];

const statusLabel = (status: string) => FILTERS.find((filter) => filter.id === status)?.label ?? humanize(status);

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
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const { data: orders, error } = useOrders(status);
  // Every order once, for the counts on the tabs (the list itself is filtered by the backend).
  const { data: allOrders } = useOrders("");
  const { data: deals } = useDeals();
  const canUpdate = can(role, "UPDATE_ORDERS");
  const canCancel = can(role, "CANCEL_ORDERS");
  const dealOf = (order: Order) => deals?.find((deal) => deal.id === order.deal_id);
  const dealNumberOf = (order: Order) => dealOf(order)?.number;
  const buyerOf = (order: Order) => {
    const deal = dealOf(order);
    return deal && (deal.buyer_identified ? deal.buyer_name || undefined : "Website visitor");
  };
  const needle = search.trim().toLowerCase();
  // Team review (19 Dec): the newest order first.
  const shown = (orders?.filter((order) => !needle || `${order.number} ${dealNumberOf(order) ?? ""} ${buyerOf(order) ?? ""}`.toLowerCase().includes(needle)) ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Team review (19 Dec): the orders in a table; a row opens the order's card (unchanged) in a side panel.
  const [openId, setOpenId] = useState<string | null>(null);
  const openOrder = orders?.find((order) => order.id === openId);
  const columns: Column<Order>[] = [
    // Team review (21 Dec): the number in its own column ("Quotation No"), not under the buyer.
    { label: "Buyer", cell: (order) => buyerOf(order) ?? "—", width: "26%" },
    { label: "Quotation No", cell: (order) => order.number, width: "20%" },
    { label: "Deal", cell: (order) => dealNumberOf(order) ?? "—", width: "18%" },
    { label: "Status", cell: (order) => statusLabel(order.status), width: "18%" },
    { label: "Ordered", cell: (order) => formatDate(order.created_at), width: "18%" },
  ];

  const tabs = FILTERS.map((filter) => {
    const count = allOrders?.filter((order) => !filter.id || order.status === filter.id).length;
    // Same style as the Inbox and Requests tabs: "All (1)", "Ready (0)".
    return { id: filter.id, label: count === undefined ? filter.label : `${filter.label} (${count})` };
  });

  return (
    <>
      <PageHeader title="Orders">
        <div className="hidden lg:block">
          <ExportButtons entity="orders" />
        </div>
      </PageHeader>
      {/* Phone and tablet (team review, 22 Dec): the filter and download icons in the right corner; a tap on the filter
          icon shows the status picker. */}
      <div className="mb-4 lg:hidden">
        <div className="flex items-center justify-end gap-2">
          <FiltersButton isOpen={areFiltersOpen} count={status ? 1 : 0} onToggle={() => setAreFiltersOpen((open) => !open)} />
          <ExportIconMenu entity="orders" alignRight />
        </div>
        {areFiltersOpen && (
          <div className="animate-enter mt-2">
            <SegmentedControl options={tabs} value={status} onChange={setStatus} label="Status" />
          </div>
        )}
      </div>
      <div className="mb-4 hidden flex-wrap items-center gap-2 lg:flex">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <div className="w-full max-w-full overflow-x-auto lg:w-auto">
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
        <DataTable phoneSearch={{ value: search, onChange: setSearch }}
          rows={shown}
          columns={columns}
          rowKey={(order) => order.id}
          activeKey={openId}
          onRowClick={(order) => setOpenId(order.id)}
          minWidth={600}
          phoneOpenLabel="Open order"
          mobileCard={(order) => (
            <>
              {/* Team review (22 Dec): the buyer and the deal number on the right, then one important fact, the status. */}
              <p className="flex justify-between gap-3 text-sm font-medium">
                <span className="truncate">{buyerOf(order) ?? order.number}</span>
                {dealNumberOf(order) && <span className="shrink-0 text-xs text-neutral-500">{dealNumberOf(order)}</span>}
              </p>
              <p className="mt-0.5 text-xs text-neutral-600">{statusLabel(order.status)}</p>
            </>
          )}
        />
      )}
      {openOrder && (
        <SideDrawer title="Order" onClose={() => setOpenId(null)}>
          <ul>
            <OrderCard order={openOrder} dealNumber={dealNumberOf(openOrder)} buyerName={buyerOf(openOrder)} canUpdate={canUpdate} canCancel={canCancel} />
          </ul>
        </SideDrawer>
      )}
    </>
  );
}

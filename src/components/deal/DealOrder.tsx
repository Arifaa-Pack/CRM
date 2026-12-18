"use client";

import { can } from "@/config/roles";
import type { DealDetail } from "@/lib/api/crm";
import { useDealOrder } from "@/lib/api/deal-work";
import { useSession } from "@/store/session";
import { OrderNextStep, OrderProgress, statusLine } from "@/components/orders/OrderFlow";
import { Section } from "@/components/ui";
import { RecordPayment } from "@/components/deal/RecordPayment";

/** The order a WON deal created, and moving it along (the deal's salesperson, manager or MD; cancelling: manager / MD). */
export function DealOrder({ deal }: { deal: DealDetail }) {
  const { role } = useSession();
  const { data: order } = useDealOrder(deal.id, deal.stage === "WON");
  if (!order) return null;

  return (
    <Section title={`Order ${order.number}`} index={5}>
      <div className="space-y-4">
        <OrderProgress order={order} />
        <div className="text-sm">
          <p className="font-medium">{statusLine(order)}</p>
          <p className="text-xs text-neutral-500">Tracking: {order.tracking_ref ?? "not added yet"}</p>
        </div>
        {can(role, "UPDATE_ORDERS") && (
          <div className="border-t border-dashed border-neutral-200 pt-4">
            <OrderNextStep order={order} canCancel={can(role, "CANCEL_ORDERS")} />
          </div>
        )}
        {/* The balance after the advance (sales, manager, MD). */}
        <div className="border-t border-dashed border-neutral-200 pt-4">
          <RecordPayment deal={deal} />
        </div>
      </div>
    </Section>
  );
}

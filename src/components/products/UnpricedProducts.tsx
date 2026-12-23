"use client";

import { can } from "@/config/roles";
import { useUnpricedProducts } from "@/lib/api/catalogue";
import { useSession } from "@/store/session";
import { Button, CAPS_LABEL } from "@/components/ui";
import { type Column, DataTable } from "@/components/DataTable";

type UnpricedItem = NonNullable<ReturnType<typeof useUnpricedProducts>["data"]>[number];

const WHY_LABEL = { no_price_tiers: "No price yet", not_quotable: "Switched off for quoting" } as const;

/** #126 (manager / MD): every product must have a price. The items the AI can't quote yet; hidden when there are none. */
export function UnpricedProducts({ onOpen }: { onOpen: (productId: string) => void }) {
  const { role } = useSession();
  const { data: items } = useUnpricedProducts(can(role, "SEE_UNPRICED"));
  if (!items?.length) return null;
  const columns: Column<UnpricedItem>[] = [
    { label: "Product", cell: (item) => item.name, sub: (item) => item.sku, width: "45%", wrap: true },
    { label: "Brand", cell: (item) => item.brand ?? "—", width: "20%" },
    { label: "Why", cell: (item) => WHY_LABEL[item.why], width: "35%" },
  ];
  return (
    // Team review (22 Dec): a table like the other pages; a row opens the product in the side panel.
    <div className="mb-4">
      <DataTable
        rows={items}
        columns={columns}
        rowKey={(item) => item.id}
        onRowClick={(item) => onOpen(item.id)}
        // Phone and tablet (team review, 22 Dec): the name only; a tap opens the details under it.
        mobileCard={(item) => <p className="text-sm font-semibold wrap-break-word">{item.name}</p>}
        phoneExpanded={(item) => (
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <dl className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2.5 text-sm">
              {[["SKU", item.sku], ["Brand", item.brand ?? "—"], ["Why", WHY_LABEL[item.why]]].map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className={`${CAPS_LABEL} pt-0.5`}>{label}</dt>
                  <dd className="min-w-0 wrap-break-word">{value}</dd>
                </div>
              ))}
            </dl>
            <Button variant="secondary" onClick={() => onOpen(item.id)} className="mt-4">
              Open product
            </Button>
          </div>
        )}
        pageSize={Infinity}
        minWidth={560}
        header={
          <>
            <h2 className={CAPS_LABEL}>
              {items.length} {items.length === 1 ? "product can't" : "products can't"} be quoted yet
            </h2>
          </>
        }
      />
    </div>
  );
}

"use client";

import { can } from "@/config/roles";
import { useUnpricedProducts } from "@/lib/api/catalogue";
import { useSession } from "@/store/session";

const WHY_LABEL = { no_price_tiers: "No price yet", not_quotable: "Switched off for quoting" } as const;

/** #126 (manager / MD): every product must have a price. The items the AI can't quote yet; hidden when there are none. */
export function UnpricedProducts({ onOpen }: { onOpen: (productId: string) => void }) {
  const { role } = useSession();
  const { data: items } = useUnpricedProducts(can(role, "SEE_UNPRICED"));
  if (!items?.length) return null;
  return (
    <section className="animate-enter mb-4 rounded-3xl border border-black bg-white/60 p-5">
      <p className="text-sm font-semibold">
        {items.length} {items.length === 1 ? "product can't" : "products can't"} be quoted yet
      </p>
      <p className="mt-0.5 text-xs text-neutral-500">Add a price (Prices tab) or switch quoting on, so the AI can quote them.</p>
      <ul className="mt-3 divide-y divide-dashed divide-neutral-200">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(item.id)} className="press -mx-2 flex w-[calc(100%+1rem)] flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-xl px-2 py-2 text-left text-sm hover:bg-black/[0.04]">
              <span className="min-w-0">
                <span className="font-medium">{item.name}</span>
                <span className="text-xs text-neutral-500">
                  {" "}
                  · {item.sku}
                  {item.brand && ` · ${item.brand}`}
                </span>
              </span>
              <span className="text-xs font-medium">{WHY_LABEL[item.why]}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

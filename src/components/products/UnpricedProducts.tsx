"use client";

import { can } from "@/config/roles";
import { useUnpricedProducts } from "@/lib/api/catalogue";
import { useSession } from "@/store/session";
import { CAPS_LABEL } from "@/components/ui";

const WHY_LABEL = { no_price_tiers: "No price yet", not_quotable: "Switched off for quoting" } as const;

/** #126 (manager / MD): every product must have a price. The items the AI can't quote yet; hidden when there are none. */
export function UnpricedProducts({ onOpen }: { onOpen: (productId: string) => void }) {
  const { role } = useSession();
  const { data: items } = useUnpricedProducts(can(role, "SEE_UNPRICED"));
  if (!items?.length) return null;
  return (
    // Usability review (18 Dec): the same white card as the Requests page, a black bold capital heading, dark text.
    <section className="animate-enter panel mb-4 p-5">
      <h2 className={CAPS_LABEL}>
        {items.length} {items.length === 1 ? "product can't" : "products can't"} be quoted yet
      </h2>
      <p className="mt-1 text-sm font-semibold text-neutral-700">Add a price (Prices tab) or switch quoting on, so the AI can quote them.</p>
      <ul className="mt-3 divide-y divide-dashed divide-neutral-200">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(item.id)} className="press -mx-2 flex w-[calc(100%+1rem)] flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-xl px-2 py-2 text-left text-sm hover-white">
              <span className="min-w-0">
                <span className="font-semibold">{item.name}</span>
                <span className="font-semibold text-neutral-700">
                  {" "}
                  · {item.sku}
                  {item.brand && ` · ${item.brand}`}
                </span>
              </span>
              <span className="font-bold">{WHY_LABEL[item.why]}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

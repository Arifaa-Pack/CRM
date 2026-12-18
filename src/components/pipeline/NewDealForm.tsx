"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { type ManualDeal, createDeal } from "@/lib/api/deal-controls";
import { FormCard, TextInput } from "@/components/forms";
import { CountrySelect } from "@/components/CodePickers";

const EMPTY = { product_text: "", phone: "", email: "", name: "", company: "", quantity: "", delivery_country: "", delivery_city: "" };

/**
 * #103: a deal entered by hand. A product description and a phone or email are enough; everything else is optional.
 * The new deal opens straight away (basic deals show "Pricing needed").
 */
export function NewDealForm({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [draft, setDraft] = useState(EMPTY);
  const update = (patch: Partial<typeof EMPTY>) => setDraft((current) => ({ ...current, ...patch }));
  const optional = (value: string) => value.trim() || null;
  const canCreate = draft.product_text.trim() !== "" && (draft.phone.trim() !== "" || draft.email.trim() !== "");

  const submit = async () => {
    const body: ManualDeal = {
      product_text: draft.product_text.trim(),
      phone: optional(draft.phone),
      email: optional(draft.email),
      name: optional(draft.name),
      company: optional(draft.company),
      quantity: optional(draft.quantity),
      delivery_country: optional(draft.delivery_country.toUpperCase()),
      delivery_city: optional(draft.delivery_city),
    };
    const deal = await createDeal(body);
    if (deal) router.push(`/deals/${deal.id}`);
  };

  return (
    <div className="mb-4">
      <FormCard title="New deal" submitLabel="Create deal" canSubmit={canCreate} onCancel={onClose} onSubmit={() => void submit()}>
        <TextInput label="Product *" placeholder="450ml foil container" autoFocus value={draft.product_text} onChange={(event) => update({ product_text: event.target.value })} maxLength={500} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextInput label="Phone" type="tel" placeholder="+971 50 000 0000" value={draft.phone} onChange={(event) => update({ phone: event.target.value })} />
          <TextInput label="Email" type="email" value={draft.email} onChange={(event) => update({ email: event.target.value })} />
          <TextInput label="Name" value={draft.name} onChange={(event) => update({ name: event.target.value })} />
          <TextInput label="Company" value={draft.company} onChange={(event) => update({ company: event.target.value })} />
          <TextInput label="Quantity (pieces)" type="number" min="1" value={draft.quantity} onChange={(event) => update({ quantity: event.target.value })} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CountrySelect label="Country" value={draft.delivery_country} onChange={(delivery_country) => update({ delivery_country })} emptyLabel="Not set" />
            <TextInput label="City" value={draft.delivery_city} onChange={(event) => update({ delivery_city: event.target.value })} />
          </div>
        </div>
        <p className="text-xs text-neutral-500">A product and a phone or email are enough. Everything else can be added later.</p>
      </FormCard>
    </div>
  );
}

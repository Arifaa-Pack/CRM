"use client";

import { Banknote } from "lucide-react";
import { useState } from "react";
import { hasMfaSession } from "@/lib/api/client";
import type { DealDetail } from "@/lib/api/crm";
import { recordPayment } from "@/lib/api/deal-work";
import { localIsoDate } from "@/lib/format";
import { DateInput, FormCard, Select, TextInput } from "@/components/forms";
import { Button } from "@/components/ui";

const METHODS = [
  { value: "", label: "Not set" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "cheque", label: "Cheque" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
];

/**
 * Team review (18 Dec): "Record payment" on a won deal, for the balance after the advance (§15.1 / D20). Every detail
 * is optional; it needs the two-step sign-in.
 */
export function RecordPayment({ deal }: { deal: DealDetail }) {
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState({ amount: "", method: "", reference: "", paidOn: localIsoDate(), note: "" });
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const hasMfa = hasMfaSession();

  if (!isOpen) {
    return (
      <Button variant="secondary" onClick={() => setIsOpen(true)}>
        <Banknote className="size-4" /> Record payment
      </Button>
    );
  }
  return (
    <FormCard
      title="Record payment"
      submitLabel="Save payment"
      canSubmit={hasMfa && (form.amount === "" || Number(form.amount) > 0)}
      onCancel={() => setIsOpen(false)}
      onSubmit={() =>
        void recordPayment(deal.id, {
          amount: form.amount || null,
          currency: deal.currency,
          method: form.method || null,
          reference: form.reference.trim() || null,
          paid_on: form.paidOn || null,
          note: form.note.trim() || null,
        }).then((result) => result !== undefined && setIsOpen(false))
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput label={`Amount (${deal.currency})`} type="number" min="0" step="any" autoFocus value={form.amount} onChange={(event) => update({ amount: event.target.value })} />
        <DateInput label="Paid on" value={form.paidOn} onChange={(paidOn) => update({ paidOn })} />
        <Select label="Method" value={form.method} onChange={(event) => update({ method: event.target.value })} options={METHODS} />
        <TextInput label="Reference" value={form.reference} onChange={(event) => update({ reference: event.target.value })} maxLength={120} placeholder="Bank or cheque number" />
      </div>
      <TextInput label="Note (optional)" value={form.note} onChange={(event) => update({ note: event.target.value })} maxLength={500} />
      {!hasMfa && <p className="text-xs font-medium">Needs the two-step sign-in (authenticator app or emailed code)</p>}
    </FormCard>
  );
}

"use client";

import { useState } from "react";
import { makeFinalQuote } from "@/lib/api/deal-work";
import { FormCard, TextArea } from "@/components/forms";
import { Button } from "@/components/ui";

/**
 * #138 (CRM-09), the worst case only: the buyer agreed where the AI could not make the final quote (on the phone, a
 * taken-over channel, an unverified e-mail, the AI holding). The staff make it at the sent quote's offer.
 */
export function FinalQuoteForm({ dealId }: { dealId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) {
    return (
      // The same input-box look as Revise and Manual quote beside it (team review, 21 Dec).
      <Button variant="field" onClick={() => setIsOpen(true)}>
        Make final quote
      </Button>
    );
  }

  const submit = async () => {
    setIsSaving(true);
    const made = await makeFinalQuote(dealId, note.trim());
    setIsSaving(false);
    if (made) setIsOpen(false);
  };

  return (
    <div className="w-full">
      <FormCard title="Make the final quote" submitLabel={isSaving ? "Making…" : "Make final quote"} canSubmit={!isSaving} onSubmit={() => void submit()} onCancel={() => setIsOpen(false)}>
        <p className="text-sm text-neutral-600">
          Only when the buyer agreed and the AI couldn&apos;t make the final quote (phone, a taken-over channel, an unverified e-mail). It uses the sent quote&apos;s offer and goes to Approval 2.
        </p>
        <TextArea label="Note (optional)" value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={2} placeholder="e.g. Agreed on the phone on 5 Dec" />
      </FormCard>
    </div>
  );
}

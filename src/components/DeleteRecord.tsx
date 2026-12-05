"use client";

import { useState } from "react";
import { hasMfaSession } from "@/lib/api/client";
import { type DeletedKind, deleteRecord } from "@/lib/api/deleted";
import { FormCard, TextInput } from "@/components/forms";

/**
 * 4 Dec (Bug_Fix_1 §1.4): "Delete …" with an optional reason. Always soft: the manager or the MD can restore it
 * from Deleted items. Deleting needs the authenticator app sign-in.
 */
export function DeleteRecord({ kind, id, label, warning, onDeleted }: { kind: Exclude<DeletedKind, "requirement">; id: string; label: string; warning?: string; onDeleted?: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const hasMfa = hasMfaSession();

  if (!isOpen) {
    return (
      <button type="button" onClick={() => setIsOpen(true)} className="press rounded-full px-3 py-1.5 text-xs font-medium text-neutral-500 hover:bg-black/5 hover:text-black">
        Delete {label.toLowerCase()}…
      </button>
    );
  }
  return (
    <FormCard
      title={`Delete this ${label.toLowerCase()}?`}
      submitLabel={`Delete ${label.toLowerCase()}`}
      canSubmit={hasMfa}
      onCancel={() => setIsOpen(false)}
      onSubmit={() =>
        void deleteRecord(kind, id, label, reason).then((result) => {
          if (result === undefined) return;
          setIsOpen(false);
          onDeleted?.();
        })
      }
    >
      <p className="text-sm text-neutral-500">It disappears from every list and from the AI. The manager or the MD can restore it from Settings → Deleted items.</p>
      {warning && <p className="text-sm font-medium">{warning}</p>}
      <TextInput label="Reason (optional)" autoFocus value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} />
      {!hasMfa && <p className="text-xs font-medium">Needs the authenticator app sign-in</p>}
    </FormCard>
  );
}

"use client";

/**
 * The deal controls from the 1 Dec decisions (CRM_API.md): who answers on each channel, follow-ups, "keep refreshing
 * this quote", a buyer's open request (with the manager's decline), and deleting a buyer's data on their request.
 */
import { UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { can } from "@/config/roles";
import { DeleteRecord } from "@/components/DeleteRecord";
import { ConfirmButton } from "@/components/ConfirmButton";
import { isClosedStage } from "@/config/stages";
import { hasMfaSession } from "@/lib/api/client";
import type { DealDetail } from "@/lib/api/crm";
import { CHANNEL_LABEL, buyerChannels, declineSpecialPrice, eraseBuyer, releaseChannels, setFollowupsPaused, setQuoteRefresh, takeOverChannels } from "@/lib/api/deal-controls";
import { formatRelative } from "@/lib/format";
import { useSession } from "@/store/session";
import { FormCard, TextArea } from "@/components/forms";
import { Button, Section } from "@/components/ui";

const MFA_NOTE = "Needs the two-step sign-in (authenticator app or emailed code)";
const SMALL_BUTTON = "press h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors disabled:opacity-40";

const OPEN_REQUEST_LABEL: Record<NonNullable<DealDetail["open_request"]>, string> = {
  special_price: "The buyer asked for a special price",
  change_request: "The buyer asked to change the quote",
  review: "Waiting for a person to review",
};

/** One line of the controls: what it is, its state, and its button. */
function ControlRow({ label, state, children }: { label: string; state: string; children?: React.ReactNode }) {
  // Usability review (18 Dec): when the card is narrow (a phone, or the 1/3 column) the buttons wrap under the label
  // instead of squeezing it to one letter per line.
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <span className="min-w-32 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-neutral-500">{state}</span>
      </span>
      {children}
    </li>
  );
}

/** A small on/off switch with its label for screen readers. */
function Switch({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300 ${checked ? "bg-black" : "bg-neutral-300"}`}>
      <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-300 ${checked ? "translate-x-5" : ""}`} />
    </button>
  );
}

/** #124: the buyer's own request is pasted in; every channel stops, then their details and messages are removed. */
function EraseForm({ deal, onClose }: { deal: DealDetail; onClose: () => void }) {
  const [words, setWords] = useState("");
  const canErase = hasMfaSession();
  return (
    <FormCard title="Delete this buyer's data" submitLabel="Delete data" canSubmit={canErase && words.trim() !== ""} onCancel={onClose} onSubmit={() => void eraseBuyer(deal, words.trim()).then((result) => result && onClose())}>
      <p className="text-sm text-neutral-500">Every channel stops and the buyer is never contacted again. Deal, quote and order numbers and amounts stay.</p>
      <TextArea label="The buyer's request (their words)" rows={2} autoFocus value={words} onChange={(event) => setWords(event.target.value)} maxLength={2000} />
      {!canErase && <p className="text-xs font-medium">{MFA_NOTE}</p>}
    </FormCard>
  );
}

/** Who answers on each of the buyer's channels, the follow-ups, quote refresh, and deleting the buyer's data. */
export function DealControlsCard({ deal, now }: { deal: DealDetail; now: number | null }) {
  const { role } = useSession();
  const router = useRouter();
  const [isErasing, setIsErasing] = useState(false);
  const isOpen = !isClosedStage(deal.stage);
  // A stop from the buyer can never be lifted: the channels then stay with nobody (§8.1).
  const isStopped = Boolean(deal.opted_out_at) || deal.ai_paused_reason === "opt_out";
  const channels = isOpen && !isStopped && can(role, "TAKE_OVER_CHANNELS") ? buyerChannels(deal) : [];
  const takenOver = deal.taken_over_channels ?? [];
  const showFollowups = isOpen && !isStopped && can(role, "PAUSE_FOLLOWUPS");
  const showRefresh = isOpen && !isStopped && can(role, "REFRESH_QUOTES");
  // After an erase the contact has no way to reach them left, so there is nothing more to delete.
  const canErase = can(role, "ERASE_BUYERS") && buyerChannels(deal).length > 0;
  // 4 Dec (§1.4): a soft delete the manager or the MD can undo, unlike the legal erase above it.
  const canDelete = can(role, "DELETE_RECORDS");

  if (channels.length === 0 && !showFollowups && !showRefresh && !canErase && !canDelete) return null;

  return (
    <Section title="Controls" index={4}>
      <ul className="-mt-3 divide-y divide-dashed divide-neutral-200">
        {channels.map((channel) => {
          const isMine = takenOver.includes(channel);
          return (
            <ControlRow key={channel} label={CHANNEL_LABEL[channel]} state={isMine ? "A person answers" : "The AI answers"}>
              {/* #215 (16 Dec): two separate buttons, never one that switches meaning */}
              <span className="flex flex-wrap gap-1.5">
                <ConfirmButton variant="plain" disabled={isMine} question={`Take over the ${CHANNEL_LABEL[channel]} chat?`} detail="The AI stops answering on this channel." confirmLabel="Take over" onConfirm={() => void takeOverChannels(deal, [channel])} className={`${SMALL_BUTTON} bg-black/5 hover:bg-black/10 disabled:opacity-40`}>
                  Take over chat
                </ConfirmButton>
                <button type="button" disabled={!isMine} onClick={() => void releaseChannels(deal, [channel])} className={`${SMALL_BUTTON} bg-black text-white hover:bg-neutral-800 disabled:opacity-40`}>
                  Give back to AI
                </button>
              </span>
            </ControlRow>
          );
        })}
        {showFollowups && (
          <ControlRow label="Follow-ups" state={deal.followups_paused_at ? `Paused${now !== null ? ` ${formatRelative(deal.followups_paused_at, now)}` : ""}` : "On: days 2, 5, 10, 17 and 24"}>
            {deal.followups_paused_at ? (
              <button type="button" onClick={() => void setFollowupsPaused(deal, false)} className={`${SMALL_BUTTON} bg-black/5 hover:bg-black/10`}>
                Resume
              </button>
            ) : (
              <ConfirmButton variant="plain" question="Pause follow-ups?" detail="The buyer gets no reminder messages until you resume." confirmLabel="Pause" onConfirm={() => void setFollowupsPaused(deal, true)} className={`${SMALL_BUTTON} bg-black/5 hover:bg-black/10`}>
                Pause
              </ConfirmButton>
            )}
          </ControlRow>
        )}
        {showRefresh && (
          <ControlRow label="Keep quote prices up to date" state={deal.auto_refresh_quote ? "A new quote whenever prices change" : "One re-quote when it expires"}>
            <Switch checked={Boolean(deal.auto_refresh_quote)} label="Keep quote prices up to date" onChange={(enabled) => void setQuoteRefresh(deal, enabled)} />
          </ControlRow>
        )}
      </ul>
      {canErase && isErasing && (
        <div className="mt-3">
          <EraseForm deal={deal} onClose={() => setIsErasing(false)} />
        </div>
      )}
      {/* Usability review (18 Dec): both as the app's normal buttons, side by side, never stretched across the card. */}
      {!isErasing && (canErase || canDelete) && (
        <div className="mt-4 flex flex-wrap items-start gap-2">
          {canErase && (
            <Button variant="secondary" onClick={() => setIsErasing(true)}>
              <UserX className="size-4" /> Delete buyer&apos;s data
            </Button>
          )}
          {canDelete && (
            <DeleteRecord
              kind="deal"
              id={deal.id}
              label="Deal"
              warning={deal.stage === "WON" ? "A deal with an order or a payment can't be deleted: cancel the order instead." : undefined}
              onDeleted={() => router.push("/pipeline")}
            />
          )}
        </div>
      )}
    </Section>
  );
}

/** A request the AI could not decide, with the holding line already sent; the manager or MD may decline a special price. */
export function OpenRequestBanner({ deal }: { deal: DealDetail }) {
  const { role } = useSession();
  const [isDeclining, setIsDeclining] = useState(false);
  const [note, setNote] = useState("");
  if (!deal.open_request) return null;
  const canDecline = deal.open_request === "special_price" && can(role, "DECLINE_SPECIAL_PRICE");
  const hasMfa = hasMfaSession();

  if (isDeclining) {
    return (
      <FormCard
        title="Decline the special price"
        submitLabel="Decline price"
        canSubmit={hasMfa && note.trim() !== ""}
        onCancel={() => setIsDeclining(false)}
        onSubmit={() => void declineSpecialPrice(deal, note.trim()).then((result) => result && setIsDeclining(false))}
      >
        <p className="text-sm text-neutral-500">The salesperson gets a task to tell the buyer with this reason. The AI keeps the buyer engaged.</p>
        <TextArea label="Reason for the buyer" rows={2} autoFocus value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} />
        {!hasMfa && <p className="text-xs font-medium">{MFA_NOTE}</p>}
      </FormCard>
    );
  }

  return (
    <div className="animate-enter glass flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl px-5 py-3 text-sm shadow-sm sm:rounded-full">
      <span className="min-w-0 flex-1">
        <span className="font-semibold">Open request:</span> {OPEN_REQUEST_LABEL[deal.open_request]}. The AI told the buyer it is being checked.
      </span>
      {canDecline && (
        <Button variant="secondary" className="h-8 px-3 text-xs" onClick={() => setIsDeclining(true)}>
          Decline special price
        </Button>
      )}
    </div>
  );
}

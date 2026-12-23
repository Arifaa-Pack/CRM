"use client";

import { useState } from "react";
import { ApiError, api, unwrap } from "@/lib/api/client";
import { type DealDetail, afterDealChange, runAction } from "@/lib/api/crm";
import { useApi } from "@/lib/api/use-api";
import { channelLabel, formatDateTime } from "@/lib/format";
import { TextArea } from "@/components/forms";
import { Button, Section } from "@/components/ui";

const winbackKey = (id: string) => `winback:${id}`;
const dealPath = (id: string) => ({ params: { path: { deal_id: id } } });

/** The newest win-back message of a LOST deal; null when none waits (the API answers 404). */
function useWinback(dealId: string, isLost: boolean) {
  return useApi(
    isLost ? winbackKey(dealId) : null,
    async () => {
      try {
        return unwrap(await api.GET("/v1/deals/{deal_id}/winback", dealPath(dealId)));
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    15_000,
  );
}

function decide(dealId: string, body: { action: "send" | "skip"; text?: string | null }) {
  return runAction(
    async () => unwrap(await api.POST("/v1/deals/{deal_id}/winback", { ...dealPath(dealId), body })),
    body.action === "send" ? "Win-back message sent" : "Win-back message skipped",
    [winbackKey(dealId), ...afterDealChange(dealId)],
  );
}

/**
 * #232 (16 Dec): three days after a deal goes LOST the AI writes one win-back message (no price, discount or
 * percentage); the salesperson edits it and sends it, or skips it. The deal stays LOST. A refusal says why (no price,
 * a stopped channel, WhatsApp's closed window without the approved template ...) in the toast.
 */
export function WinbackPanel({ deal }: { deal: DealDetail }) {
  const { data: winback } = useWinback(deal.id, deal.stage === "LOST");
  // The AI's draft fills the box; once the salesperson types, their own text is kept.
  const [edited, setEdited] = useState<string | null>(null);
  const draft = winback?.draft ?? "";
  const text = edited ?? draft;

  if (!winback) return null;
  const where = winback.channel ? ` on ${channelLabel(winback.channel)}` : "";
  return (
    <Section title="Win-back message" index={4}>
      {winback.status === "drafting" && <p className="text-sm text-neutral-500">The AI is writing the message…</p>}
      {winback.status === "sent" && (
        <div className="space-y-2 text-sm">
          <p className="text-neutral-500">Sent{where}.</p>
          {winback.sent && <p className="whitespace-pre-line wrap-anywhere">{winback.sent}</p>}
        </div>
      )}
      {winback.status === "skipped" && <p className="text-sm text-neutral-500">Skipped: no win-back message was sent.</p>}
      {(winback.status === "ready" || winback.status === "write") && (
        <div className="space-y-3">
          <p className="text-sm text-neutral-600">
            {winback.status === "ready" ? `The AI wrote this message${where}. Edit it if you like, then send it or skip it.` : `The AI could not write it: write the message${where} yourself, or skip it.`}
            {winback.lost_at && ` Lost ${formatDateTime(winback.lost_at)}.`}
          </p>
          <TextArea label="Message" rows={5} value={text} onChange={(event) => setEdited(event.target.value)} maxLength={2000} />
          <p className="text-xs text-neutral-500">No price, discount or percentage: the platform refuses them here.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!text.trim()} onClick={() => void decide(deal.id, { action: "send", text: text.trim() === draft.trim() ? null : text.trim() })}>
              Send
            </Button>
            <Button variant="secondary" onClick={() => void decide(deal.id, { action: "skip" })}>
              Skip
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}

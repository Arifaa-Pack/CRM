"use client";

import { useState } from "react";
import { STAGES, stageLabel } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import type { Deal } from "@/lib/api/crm";
import { SegmentedControl } from "@/components/ui";
import { TABLE_BODY } from "@/components/DataTable";
import { useShowMore } from "@/components/Pagination";
import { useNow } from "@/hooks/useNow";
import { useOpenRow } from "@/components/PhoneAccordion";
import { PhoneDealRow } from "@/components/pipeline/PhoneDealRow";

/**
 * The board on a phone or tablet (usability review, 18 Dec): the team found the sideways columns hard to use there.
 * Team review (22 Dec): the stages as a sideways row of chips with their counts (like the Inbox tabs), then the chosen
 * stage's deals as a simple list: only the buyer and the deal number; the deal page shows the rest. Drag and drop and
 * the quick move are for the laptop board.
 */
export function StageList({ deals }: { deals: Deal[] }) {
  const [chosenStage, setChosenStage] = useState<DealStage | null>(null);
  const countOf = (stage: DealStage) => deals.filter((deal) => deal.stage === stage).length;
  // Until a tab is tapped: the first stage that has deals.
  const stage = chosenStage ?? STAGES.find((item) => countOf(item.id) > 0)?.id ?? STAGES[0].id;
  const stageDeals = deals.filter((deal) => deal.stage === stage);
  const more = useShowMore(stageDeals);
  const now = useNow();
  const openRow = useOpenRow();

  return (
    <div className="space-y-3">
      <SegmentedControl options={STAGES.map((item) => ({ id: item.id, label: `${item.label} (${countOf(item.id)})` }))} value={stage} onChange={setChosenStage} label="Stage" phoneChips />

      {stageDeals.length === 0 ? (
        <p className="animate-enter panel py-12 text-center text-sm font-medium text-neutral-500">No deals in {stageLabel(stage)}</p>
      ) : (
        <ul className={`animate-enter panel p-1.5 ${TABLE_BODY}`}>
          {more.shownItems.map((deal) => (
            <li key={deal.id}>
              <PhoneDealRow deal={deal} now={now} isOpen={openRow.openKey === deal.id} onToggle={() => openRow.toggle(deal.id)} />
            </li>
          ))}
        </ul>
      )}
      {more.hasMore && (
        <button type="button" onClick={more.showMore} className="press glass block h-11 w-full rounded-full text-sm font-semibold shadow-sm hover-white">
          Show more
        </button>
      )}
    </div>
  );
}

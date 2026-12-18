"use client";

import { useRouter } from "next/navigation";
import type { DealStage } from "@/lib/api/client";
import { EMPTY_FILTERS, type PipelineFilters } from "@/lib/pipeline-cards";
import { storeValue } from "@/hooks/useRemembered";

/**
 * Team review (18 Dec, item 80): a click on a dashboard bar or a salesperson opens the matching list, already
 * filtered: the Pipeline by stage, by salesperson or by buyer, and Requests by type.
 */
export function useOpenList() {
  const router = useRouter();
  const openPipeline = (view: "BOARD" | "TABLE", filters: Partial<PipelineFilters>) => {
    storeValue("pipeline.filters", { ...EMPTY_FILTERS, ...filters });
    router.push(`/pipeline?view=${view}`);
  };
  return {
    byStage: (stage: DealStage) => openPipeline("BOARD", { stage }),
    bySalesperson: (ownerId: string) => openPipeline("TABLE", { ownerId }),
    byBuyer: (name: string) => openPipeline("TABLE", { search: name }),
    requestsOfType: (type: string) => {
      storeValue("requests.filters", { type, owner: "", escalated: "", deal: "" });
      router.push("/requests");
    },
  };
}

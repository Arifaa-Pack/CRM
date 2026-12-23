import { STAGES } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";

const OPEN_STAGES = STAGES.filter((stage) => stage.id !== "LOST");

/** A step bar showing how far the deal has come. A lost deal stays grey from the stage it was lost at. */
export function StageProgress({ stage }: { stage: DealStage }) {
  const currentIndex = OPEN_STAGES.findIndex((item) => item.id === stage);
  const isLost = stage === "LOST";

  return (
    <>
    {/* On a phone the stage names under the bar don't fit, so the current one is written above it (usability review,
        18 Dec): "QUOTATION · Step 3 of 6", or "LOST". */}
    <p className="mb-3 flex items-baseline justify-between gap-2 sm:hidden">
      <span className="text-xs font-bold tracking-wide text-black uppercase">{isLost ? "Lost" : (OPEN_STAGES[currentIndex]?.label ?? stage)}</span>
      {!isLost && currentIndex >= 0 && <span className="text-xs font-semibold text-neutral-600">Step {currentIndex + 1} of {OPEN_STAGES.length}</span>}
    </p>
    {/* One column per stage, so the bar always fills the card (7 fixed columns left an empty slot once Payment went, #321). */}
    <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${OPEN_STAGES.length}, minmax(0, 1fr))` }} aria-label="Deal progress">
      {OPEN_STAGES.map((item, index) => {
        const isDone = !isLost && index <= currentIndex;
        const isCurrent = !isLost && index === currentIndex;
        return (
          <li key={item.id} aria-current={isCurrent ? "step" : undefined} className="group cursor-default">
            <div className={`h-1.5 rounded-full transition-all duration-500 group-hover:scale-y-150 ${isDone ? "bg-black" : "bg-neutral-200 group-hover:bg-neutral-400"}`} />
            <p className={`mt-2 hidden text-[11px] leading-tight transition-colors group-hover:text-black sm:block ${isCurrent ? "font-semibold text-black" : isDone ? "text-neutral-600" : "text-neutral-400"}`}>
              {item.label}
            </p>
          </li>
        );
      })}
    </ol>
    </>
  );
}

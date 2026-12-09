"use client";

import { useState } from "react";
import { type KillSwitchLevel, setKillSwitch, useKillSwitch } from "@/lib/api/admin";
import { Button, LoadingState } from "@/components/ui";

/** D35: each level stops more, from nothing to holding every outgoing message. */
const LEVELS: { id: KillSwitchLevel; label: string; stops: string }[] = [
  { id: "off", label: "Off", stops: "Everything runs normally" },
  { id: "marketing", label: "Marketing", stops: "Stops marketing messages" },
  { id: "calls", label: "Calls", stops: "Stops AI calls" },
  { id: "text_only", label: "Text only", stops: "Stops calls and voice; text still goes out" },
  { id: "hold", label: "Hold", stops: "Holds every outgoing message" },
];

/** The kill switch: admin or MD (MFA) sets the level; every change is logged. */
export function KillSwitchPanel({ canSet }: { canSet: boolean }) {
  const { data: state } = useKillSwitch();
  // A level changes what buyers receive at once, so a click first asks to confirm.
  const [asking, setAsking] = useState<KillSwitchLevel | null>(null);
  if (!state) return <LoadingState />;
  const askingLevel = LEVELS.find((level) => level.id === asking);
  // What the backend says is stopped at this level.
  const stopped = [state.marketing_stopped && "marketing messages", state.calls_stopped && "AI calls", state.voice_stopped && "voice", state.all_held && "every outgoing message (held)"].filter(Boolean);
  return (
    <div className="space-y-3">
      <p className="animate-enter px-1 text-sm">
        <span className="font-semibold">Stopped now:</span> {stopped.length ? stopped.join(", ") : "nothing, everything runs normally"}
      </p>
      <ul className="animate-enter grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {LEVELS.map((level) => {
          const isCurrent = state.level === level.id;
          return (
            <li key={level.id}>
              <button
                disabled={!canSet || isCurrent}
                onClick={() => setAsking(level.id)}
                aria-pressed={isCurrent}
                className={`lift h-full w-full rounded-[1.75rem] p-5 text-left transition-colors disabled:cursor-default ${isCurrent ? "panel-dark" : "panel hover:bg-white"}`}
              >
                <p className="text-lg font-medium tracking-tight">{level.label}</p>
                <p className={`mt-1 text-sm ${isCurrent ? "text-neutral-300" : "text-neutral-500"}`}>{level.stops}</p>
              </button>
            </li>
          );
        })}
      </ul>
      {askingLevel && (
        <div className="animate-enter panel flex flex-wrap items-center gap-3 p-4">
          <p className="text-sm">
            <span className="font-semibold">Switch to {askingLevel.label}?</span> {askingLevel.stops}.
          </p>
          <div className="ml-auto flex gap-2">
            <Button onClick={() => void setKillSwitch(askingLevel.id).then(() => setAsking(null))}>Yes, switch</Button>
            <Button variant="secondary" onClick={() => setAsking(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

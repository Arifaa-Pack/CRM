"use client";

import { useState } from "react";
import { type KillChannel, type KillSwitchLevel, setKillSwitch, setKillSwitchChannel, useKillSwitch } from "@/lib/api/admin";
import { Button, LoadingState } from "@/components/ui";

/** D35: each level stops more, from nothing to holding every outgoing message. */
const LEVELS: { id: KillSwitchLevel; label: string; stops: string }[] = [
  { id: "off", label: "Off", stops: "Everything runs normally" },
  { id: "marketing", label: "Marketing", stops: "Stops marketing messages" },
  { id: "calls", label: "Calls", stops: "Stops AI calls" },
  { id: "text_only", label: "Text only", stops: "Stops calls and voice; text still goes out" },
  { id: "hold", label: "Hold", stops: "Holds every outgoing message" },
];

/** #278 (16 Dec): each channel on or off on its own, whatever the level (§19 "or one channel"). */
const CHANNELS: { id: KillChannel; label: string }[] = [
  { id: "whatsapp", label: "WhatsApp" },
  { id: "email", label: "Email" },
  { id: "telegram", label: "Telegram" },
  { id: "phone", label: "Calls" },
  { id: "web_chat", label: "Website chat" },
  { id: "voice", label: "Website voice" },
];

/** The kill switch: the admin, the manager or the MD (two-step sign-in) set the level or a channel; every change is logged. */
/** Every level and channel box: one height, padding and corner, so the two rows match (usability review, 18 Dec). */
const BOX = "flex h-28 w-full flex-col justify-start rounded-[1.75rem] p-4 text-left transition-colors disabled:cursor-default";

export function KillSwitchPanel({ canSet }: { canSet: boolean }) {
  const { data: state } = useKillSwitch();
  // A level changes what buyers receive at once, so a click first asks to confirm.
  const [asking, setAsking] = useState<KillSwitchLevel | null>(null);
  const [askingChannel, setAskingChannel] = useState<KillChannel | null>(null);
  if (!state) return <LoadingState />;
  const askingLevel = LEVELS.find((level) => level.id === asking);
  // What the backend says is stopped at this level.
  const stopped = [state.marketing_stopped && "marketing messages", state.calls_stopped && "AI calls", state.voice_stopped && "voice", state.all_held && "every outgoing message (held)"].filter(Boolean);
  return (
    <div className="space-y-3">
      <p className="animate-enter px-1 text-sm">
        <span className="font-semibold">Stopped now:</span> {stopped.length ? stopped.join(", ") : "nothing, everything runs normally"}
      </p>
      {/* Usability review (18 Dec): both rows fill the full width (5 levels, 6 channels) and every box has the same
          height, padding and text, so the two rows read as one set. */}
      <ul className="animate-enter grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {LEVELS.map((level) => {
          const isCurrent = state.level === level.id;
          return (
            <li key={level.id}>
              <button
                disabled={!canSet || isCurrent}
                onClick={() => setAsking(level.id)}
                aria-pressed={isCurrent}
                title={level.stops}
                className={`lift ${BOX} ${isCurrent ? "panel-dark" : "panel hover-white"}`}
              >
                <p className="font-medium tracking-tight">{level.label}</p>
                <p className={`mt-1 line-clamp-2 text-sm ${isCurrent ? "text-neutral-300" : "text-neutral-500"}`}>{level.stops}</p>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="animate-enter px-1 pt-3 text-sm font-semibold">One channel at a time</p>
      <ul className="animate-enter grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {CHANNELS.map((channel) => {
          const isOff = Boolean(state.channels?.[channel.id]);
          return (
            <li key={channel.id}>
              <button
                disabled={!canSet}
                onClick={() => setAskingChannel(channel.id)}
                aria-pressed={isOff}
                className={`lift ${BOX} ${isOff ? "panel-dark" : "panel hover-white"}`}
              >
                <p className="font-medium tracking-tight">{channel.label}</p>
                <p className={`mt-1 text-sm ${isOff ? "text-neutral-300" : "text-neutral-500"}`}>{isOff ? "Off" : "On"}</p>
              </button>
            </li>
          );
        })}
      </ul>
      {askingChannel && (
        <div className="animate-enter panel flex flex-wrap items-center gap-3 p-4">
          <p className="text-sm">
            <span className="font-semibold">
              Switch {CHANNELS.find((channel) => channel.id === askingChannel)?.label} {state.channels?.[askingChannel] ? "on" : "off"}?
            </span>{" "}
            {state.channels?.[askingChannel] ? "Messages go out and are answered on it again." : askingChannel === "web_chat" ? "The website chat answers with the enquiry form instead of the AI." : "Nothing goes out or is answered on it until it is switched on."}
          </p>
          <div className="ml-auto flex gap-2">
            <Button onClick={() => void setKillSwitchChannel(askingChannel, !state.channels?.[askingChannel]).then(() => setAskingChannel(null))}>Yes, switch</Button>
            <Button variant="secondary" onClick={() => setAskingChannel(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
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

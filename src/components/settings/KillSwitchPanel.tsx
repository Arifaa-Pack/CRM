"use client";

import { useState } from "react";
import { type KillChannel, type KillSwitchLevel, setKillSwitch, setKillSwitchChannel, useKillSwitch } from "@/lib/api/admin";
import { ConfirmDialog } from "@/components/ConfirmButton";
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
// Phone (team, 23 Dec): one card per group with a short row each, not big boxes; the chosen row is black.
const BOX = "flex w-full flex-col justify-start text-left transition-colors disabled:cursor-default lg:h-28 lg:rounded-[1.75rem] lg:p-4 max-lg:rounded-2xl max-lg:px-3.5 max-lg:py-2.5";
const PHONE_CARD = "max-lg:panel max-lg:flex max-lg:flex-col max-lg:gap-0.5 max-lg:p-1.5";
const boxLook = (isDark: boolean) => (isDark ? "lg:panel-dark max-lg:bg-black max-lg:text-white" : "lg:panel lg:hover-white max-lg:active:bg-neutral-100");

export function KillSwitchPanel({ canSet }: { canSet: boolean }) {
  const { data: state } = useKillSwitch();
  // A level changes what buyers receive at once, so a click first asks to confirm.
  const [asking, setAsking] = useState<KillSwitchLevel | null>(null);
  const [askingChannel, setAskingChannel] = useState<KillChannel | null>(null);
  // Phone and tablet (team, 23 Dec): the question pops up in the middle of the screen, not far down the page.
  const [inPopup, setInPopup] = useState(false);
  const ask = (open: () => void) => () => (setInPopup(window.matchMedia("(max-width: 1023px)").matches), open());
  if (!state) return <LoadingState />;
  const askingLevel = LEVELS.find((level) => level.id === asking);
  const channelDetail = (channel: KillChannel) =>
    state.channels?.[channel] ? "Messages go out and are answered on it again." : channel === "web_chat" ? "The website chat answers with the enquiry form instead of the AI." : "Nothing goes out or is answered on it until it is switched on.";
  // What the backend says is stopped at this level.
  const stopped = [state.marketing_stopped && "marketing messages", state.calls_stopped && "AI calls", state.voice_stopped && "voice", state.all_held && "every outgoing message (held)"].filter(Boolean);
  return (
    <div className="space-y-3">
      <p className="animate-enter px-1 text-sm">
        <span className="font-semibold">Stopped now:</span> {stopped.length ? stopped.join(", ") : "nothing, everything runs normally"}
      </p>
      {/* Usability review (18 Dec): both rows fill the full width (5 levels, 6 channels) and every box has the same
          height, padding and text, so the two rows read as one set. */}
      <ul className={`animate-enter grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 ${PHONE_CARD}`}>
        {LEVELS.map((level) => {
          const isCurrent = state.level === level.id;
          return (
            <li key={level.id} data-find={`kill-${level.id}`}>
              <button
                disabled={!canSet || isCurrent}
                onClick={ask(() => setAsking(level.id))}
                aria-pressed={isCurrent}
                title={level.stops}
                className={`lg:lift ${BOX} ${boxLook(isCurrent)}`}
              >
                <p className="font-medium tracking-tight">{level.label}</p>
                <p className={`mt-1 line-clamp-2 text-sm max-lg:mt-0.5 max-lg:text-xs ${isCurrent ? "text-neutral-300" : "text-neutral-500"}`}>{level.stops}</p>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="animate-enter px-1 pt-3 text-sm font-semibold">One channel at a time</p>
      <ul className={`animate-enter grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 ${PHONE_CARD}`}>
        {CHANNELS.map((channel) => {
          const isOff = Boolean(state.channels?.[channel.id]);
          return (
            <li key={channel.id} data-find={`kill-${channel.id}`}>
              <button
                disabled={!canSet}
                onClick={ask(() => setAskingChannel(channel.id))}
                aria-pressed={isOff}
                className={`lg:lift ${BOX} ${boxLook(isOff)} max-lg:flex-row max-lg:items-center max-lg:justify-between max-lg:py-3`}
              >
                <p className="font-medium tracking-tight">{channel.label}</p>
                <p className={`mt-1 text-sm max-lg:mt-0 ${isOff ? "text-neutral-300" : "text-neutral-500"}`}>{isOff ? "Off" : "On"}</p>
              </button>
            </li>
          );
        })}
      </ul>
      {askingChannel && inPopup && (
        <ConfirmDialog
          question={`Switch ${CHANNELS.find((channel) => channel.id === askingChannel)?.label} ${state.channels?.[askingChannel] ? "on" : "off"}?`}
          detail={channelDetail(askingChannel)}
          confirmLabel="Yes, switch"
          onCancel={() => setAskingChannel(null)}
          onConfirm={() => void setKillSwitchChannel(askingChannel, !state.channels?.[askingChannel]).then(() => setAskingChannel(null))}
        />
      )}
      {askingLevel && inPopup && (
        <ConfirmDialog question={`Switch to ${askingLevel.label}?`} detail={`${askingLevel.stops}.`} confirmLabel="Yes, switch" onCancel={() => setAsking(null)} onConfirm={() => void setKillSwitch(askingLevel.id).then(() => setAsking(null))} />
      )}
      {askingChannel && !inPopup && (
        <div className="animate-enter panel flex flex-wrap items-center gap-3 p-4">
          <p className="text-sm">
            <span className="font-semibold">
              Switch {CHANNELS.find((channel) => channel.id === askingChannel)?.label} {state.channels?.[askingChannel] ? "on" : "off"}?
            </span>{" "}
            {channelDetail(askingChannel)}
          </p>
          <div className="ml-auto flex gap-2">
            <Button onClick={() => void setKillSwitchChannel(askingChannel, !state.channels?.[askingChannel]).then(() => setAskingChannel(null))}>Yes, switch</Button>
            <Button variant="secondary" onClick={() => setAskingChannel(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {askingLevel && !inPopup && (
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

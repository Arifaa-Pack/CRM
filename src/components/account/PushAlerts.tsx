"use client";

import { useEffect, useState } from "react";
import { type PushState, readPushState, turnOffPush, turnOnPush } from "@/lib/api/notifications";

import { InlineLoading } from "@/components/PageSpinner";
const STATE_TEXT: Record<PushState, string> = {
  on: "On: this device shows an alert when something new arrives.",
  off: "Off: notifications show only in the bell while the CRM is open.",
  blocked: "Blocked in this browser's settings. Allow notifications for this site there, then come back.",
  unsupported: "This browser can't show alerts. On an iPhone, add the CRM to the home screen first.",
};

/** WP-D9: browser and phone alerts for this device (Web Push); every device is turned on separately. */
export function PushAlerts() {
  const [state, setState] = useState<PushState | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    void readPushState().then(setState);
  }, []);

  if (state === null) return <InlineLoading />;
  const isOn = state === "on";
  const canSwitch = state === "on" || state === "off";
  const toggle = async () => {
    setIsBusy(true);
    setState(await (isOn ? turnOffPush() : turnOnPush()));
    setIsBusy(false);
  };

  return (
    <div className="flex items-center gap-4">
      {/* Subscribing waits for the browser's push service, which can take a few seconds. */}
      <p className="min-w-0 flex-1 text-sm text-neutral-600">{isBusy ? (isOn ? "Turning off…" : "Turning on… this can take a few seconds.") : STATE_TEXT[state]}</p>
      {canSwitch && (
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-label="Alerts on this device"
          disabled={isBusy}
          onClick={() => void toggle()}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300 disabled:opacity-50 ${isOn ? "bg-black" : "bg-neutral-300"}`}
        >
          <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-300 ${isOn ? "translate-x-5" : ""}`} />
        </button>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { type Setting, saveSetting, setFeatureFlag, useFeatureFlags, useSettings } from "@/lib/api/admin";
import { formatDateTime, humanize } from "@/lib/format";
import { Button, ErrorState, LoadingState } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmButton";
import { FieldGroup, PillList, Toggle, UnitInput } from "@/components/settings/SettingControls";

/**
 * Feature switches have their own list (GET /v1/feature-flags, 2 Dec) and save through PUT /v1/feature-flags/<key>.
 * The backend may also list them among the settings as "features.<key>": those rows give the description only.
 */
const FLAG_PREFIX = "features.";

/** Plain names and units for the known settings; a new one from the backend still shows with a tidied key. */
const KNOWN: Record<string, { label: string; unit?: string }> = {
  approval_sla_hours: { label: "Approval time limit", unit: "hours" },
  follow_up_days: { label: "Follow-up days", unit: "days" },
  vat_rate_pct: { label: "VAT", unit: "%" },
  default_incoterm: { label: "Default Incoterm" },
  quote_validity_days: { label: "Quote valid for", unit: "days" },
  business_hours: { label: "Business hours" },
  opt_out_keywords: { label: "Opt-out words" },
  "quote.extra_terms": { label: "Extra terms on every quotation" },
  "features.scraping": { label: "Price scraper" },
  "features.news_digest": { label: "News digest" },
  "features.voice_calls": { label: "AI voice calls" },
};

const nameOf = (key: string) => KNOWN[key]?.label ?? humanize(key.replace(FLAG_PREFIX, "").replace(/\./g, " ")).replace(/\b(sla|vat|ai|fx)\b/gi, (word) => word.toUpperCase());

type Value = Setting["value"];
const isList = (value: Value): value is (string | number)[] => Array.isArray(value);
const isGroup = (value: Value): value is Record<string, string | number> => typeof value === "object" && value !== null && !Array.isArray(value);

/** #219 (16 Dec): `quote.extra_terms`, an English and an Arabic text printed last on every quotation (no amounts). */
function TermsInput({ value, disabled, onChange }: { value: Record<string, string>; disabled: boolean; onChange: (value: Record<string, string>) => void }) {
  const box = "glass min-h-20 w-full rounded-3xl px-4 py-2.5 text-sm shadow-sm outline-none focus:border-black disabled:opacity-60";
  return (
    <div className="grid w-full grid-cols-1 gap-2">
      <textarea aria-label="Extra terms in English" placeholder="English (printed last; no amounts)" value={value.en ?? ""} disabled={disabled} maxLength={2000} onChange={(event) => onChange({ ...value, en: event.target.value })} className={box} />
      <textarea aria-label="Extra terms in Arabic" placeholder="العربية" dir="rtl" value={value.ar ?? ""} disabled={disabled} maxLength={2000} onChange={(event) => onChange({ ...value, ar: event.target.value })} className={box} />
    </div>
  );
}

function SettingRow({ setting, canEdit }: { setting: Setting; canEdit: boolean }) {
  const [draft, setDraft] = useState<Value>(setting.value);
  // BE-27 (19 Dec): the backend names every setting and its unit; the screen's own names are the fallback
  const label = setting.label ?? nameOf(setting.key);
  const unit = setting.unit ?? KNOWN[setting.key]?.unit;
  const isChanged = JSON.stringify(draft) !== JSON.stringify(setting.value);
  // SettingOut.value has no fixed type, so the backend may send null (not set yet): it shows as an empty box.
  const isValid = draft !== "" && draft !== null && !(isList(draft) && draft.length === 0);
  const isDisabled = !canEdit;

  const save = (value: Value) =>
    void (setting.key.startsWith(FLAG_PREFIX) && typeof value === "boolean" ? setFeatureFlag(setting.key.slice(FLAG_PREFIX.length), value) : saveSetting(setting.key, value));

  const control =
    setting.key === "quote.extra_terms" ? (
      <TermsInput value={(isGroup(draft) ? draft : {}) as Record<string, string>} disabled={isDisabled} onChange={setDraft} />
    ) : typeof setting.value === "boolean" ? (
      <Toggle checked={setting.value} label={label} disabled={isDisabled} onChange={save} />
    ) : isList(draft) ? (
      <PillList values={draft} unit={unit} isNumber={typeof (setting.value as unknown[])[0] === "number"} label={label} disabled={isDisabled} onChange={setDraft} />
    ) : isGroup(draft) ? (
      <FieldGroup value={draft} disabled={isDisabled} onChange={setDraft} />
    ) : (
      <UnitInput value={(draft ?? "") as string | number} unit={unit} isNumber={typeof setting.value === "number"} label={label} disabled={isDisabled} onChange={setDraft} />
    );

  return (
    // A group of boxes (business hours) needs more room: its label sits above it until the screen is wide.
    <li className={`group grid grid-cols-1 gap-3 py-5 ${isGroup(draft) ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] xl:items-center" : "sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center"}`}>
      <div className="min-w-0" title={`Changed ${formatDateTime(setting.updated_at)}`}>
        <p className="text-sm font-medium transition-transform duration-500 ease-(--ease-smooth) group-hover:translate-x-1">{label}</p>
        {/* "(v2)" is an internal version name: people read "(coming later)". */}
        <p className="text-xs text-neutral-500">{setting.description?.replace(/\s*\(v2\)/i, " (coming later)")}</p>
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (isValid) save(draft);
        }}
      >
        {control}
        {canEdit && isChanged && (
          <Button type="submit" disabled={!isValid} className="shrink-0">
            Save
          </Button>
        )}
      </form>
    </li>
  );
}

/**
 * §20.11 the feature switches, each with its real state (GET /v1/feature-flags). #264 (16 Dec): each says its own
 * purpose and its default (the matching "features.<key>" setting's description for an older backend).
 */
function FeatureSwitches({ canEdit, settings }: { canEdit: boolean; settings: Setting[] }) {
  const { data: flags, error } = useFeatureFlags();
  // A switch asks first (team review, 18 Dec): it changes how the whole app behaves at once.
  const [asking, setAsking] = useState<{ key: string; label: string; enabled: boolean } | null>(null);
  if (error && !flags) return <ErrorState message={error.message} />;
  if (!flags) return <LoadingState />;
  if (flags.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-lg font-medium tracking-tight">Feature switches</h2>
      <ul className="animate-enter panel divide-y divide-dashed divide-neutral-200 px-6 py-1 md:px-8">
        {flags.map((flag) => {
          const key = `${FLAG_PREFIX}${flag.key}`;
          const label = nameOf(key);
          const description = flag.purpose || settings.find((setting) => setting.key === key)?.description;
          return (
            <li key={flag.key} className="flex items-center gap-4 py-5" title={`Changed ${formatDateTime(flag.updated_at)}`}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{label}</p>
                {/* The switch says On or Off itself. */}
                {description && <p className="text-xs text-neutral-500">{description.replace(/\s*\(v2\)/i, " (coming later)")}</p>}
                {typeof flag.default === "boolean" && <p className="text-[11px] text-neutral-400">Default: {flag.default ? "on" : "off"}{flag.enabled !== flag.default ? " · changed" : ""}</p>}
              </div>
              <Toggle checked={flag.enabled} label={label} disabled={!canEdit} onChange={(enabled) => setAsking({ key: flag.key, label, enabled })} />
            </li>
          );
        })}
      </ul>
      {asking && (
        <ConfirmDialog
          question={`Turn ${asking.enabled ? "on" : "off"} ${asking.label}?`}
          detail="It changes for everyone at once."
          confirmLabel={asking.enabled ? "Turn on" : "Turn off"}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            void setFeatureFlag(asking.key, asking.enabled);
            setAsking(null);
          }}
        />
      )}
    </section>
  );
}

/** §20.11 business settings: timers, follow-up days, VAT, Incoterm, validity, hours, opt-out rules; then the feature switches. */
export function BusinessSettings({ canEdit }: { canEdit: boolean }) {
  const { data: settings, error } = useSettings();
  if (error && !settings) return <ErrorState message={error.message} />;
  if (!settings) return <LoadingState />;
  // The switches have their own list now, so they are not repeated among the settings.
  const plainSettings = settings.filter((setting) => !setting.key.startsWith(FLAG_PREFIX));
  return (
    <div className="space-y-6">
      <ul className="animate-enter panel divide-y divide-dashed divide-neutral-200 px-6 py-1 md:px-8">
        {plainSettings.map((setting) => (
          <SettingRow key={`${setting.key}-${setting.updated_at}`} setting={setting} canEdit={canEdit} />
        ))}
      </ul>
      <FeatureSwitches canEdit={canEdit} settings={settings} />
    </div>
  );
}

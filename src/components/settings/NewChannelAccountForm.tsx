"use client";

import { useState } from "react";
import { hasMfaSession } from "@/lib/api/client";
import { type NewChannelAccount, addChannelAccount } from "@/lib/api/admin";
import { FormCard, Select, TextInput } from "@/components/forms";
import { CountryList } from "@/components/CodePickers";

type Channel = NewChannelAccount["channel"];

/** What each channel asks for: the provider(s), the provider's own id and the address people see. */
const CHANNELS: Record<Channel, { label: string; providers: { value: NewChannelAccount["provider"]; label: string }[]; idLabel: string; addressLabel: string; addressHint: string }> = {
  whatsapp: { label: "WhatsApp", providers: [{ value: "meta_cloud", label: "Meta Cloud API" }], idLabel: "Meta phone number ID", addressLabel: "Number", addressHint: "+971501234567" },
  email: {
    label: "Email",
    providers: [
      { value: "stalwart", label: "Stalwart (own mail server)" },
      { value: "ses", label: "Amazon SES" },
    ],
    idLabel: "Mailbox ID",
    addressLabel: "Address",
    addressHint: "sales@arifapack.com",
  },
  telegram: { label: "Telegram", providers: [{ value: "telegram_bot", label: "Telegram bot" }], idLabel: "Bot ID", addressLabel: "Bot username", addressHint: "@ArifaPackBot" },
};

/**
 * WP-E7 (API-01), admin with MFA: add a company number, address or bot. The token itself is never typed here, only
 * the name of the secret that holds it. The same account twice, or a second default, is refused by the backend.
 */
export function NewChannelAccountForm({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ channel: "whatsapp" as Channel, provider: "meta_cloud" as NewChannelAccount["provider"], externalId: "", displayName: "", address: "", secretRef: "", purpose: "customer" as NonNullable<NewChannelAccount["purpose"]>, countries: "", isDefault: false });
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const spec = CHANNELS[form.channel];
  const codes = form.countries.split(/[\s,]+/).filter(Boolean).map((code) => code.toUpperCase());
  const hasMfa = hasMfaSession();
  const isComplete = [form.externalId, form.displayName, form.address, form.secretRef].every((value) => value.trim()) && codes.every((code) => /^[A-Z]{2}$/.test(code));

  const submit = () =>
    void addChannelAccount({
      channel: form.channel,
      provider: form.provider,
      external_account_id: form.externalId.trim(),
      display_name: form.displayName.trim(),
      address: form.address.trim(),
      secret_ref: form.secretRef.trim(),
      purpose: form.purpose,
      status: "active",
      region: null,
      countries: codes,
      is_default: form.isDefault,
    }).then((result) => result && onClose());

  return (
    <FormCard title="Add a number or address" submitLabel="Add" canSubmit={isComplete && hasMfa} onCancel={onClose} onSubmit={submit}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label="Channel"
          value={form.channel}
          onChange={(event) => {
            const channel = event.target.value as Channel;
            update({ channel, provider: CHANNELS[channel].providers[0].value });
          }}
          options={(Object.keys(CHANNELS) as Channel[]).map((value) => ({ value, label: CHANNELS[value].label }))}
        />
        {spec.providers.length > 1 && <Select label="Provider" value={form.provider} onChange={(event) => update({ provider: event.target.value as NewChannelAccount["provider"] })} options={spec.providers} />}
        <TextInput label={spec.addressLabel} placeholder={spec.addressHint} value={form.address} onChange={(event) => update({ address: event.target.value })} maxLength={320} />
        <TextInput label="Name" placeholder="Arifa Pack Sales" value={form.displayName} onChange={(event) => update({ displayName: event.target.value })} maxLength={200} />
        <TextInput label={spec.idLabel} value={form.externalId} onChange={(event) => update({ externalId: event.target.value })} maxLength={200} />
        <TextInput label="Secret name (where the token is kept)" placeholder="whatsapp/gulf-token" value={form.secretRef} onChange={(event) => update({ secretRef: event.target.value })} maxLength={500} />
        <Select
          label="Used for"
          value={form.purpose}
          onChange={(event) => update({ purpose: event.target.value as typeof form.purpose })}
          options={[
            { value: "customer", label: "Buyers" },
            { value: "internal_alerts", label: "Staff alerts" },
          ]}
        />
        <CountryList label="Countries" values={codes} onChange={(list) => update({ countries: list.join(", ") })} emptyText="All countries" />
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={form.isDefault} onChange={(event) => update({ isDefault: event.target.checked })} className="size-4 accent-black" /> Default for this channel
      </label>
      <p className="text-xs text-neutral-500">Never paste the token itself: only the name of the secret that holds it.</p>
      {!hasMfa && <p className="text-xs font-medium">Needs the two-step sign-in (authenticator app or emailed code)</p>}
    </FormCard>
  );
}

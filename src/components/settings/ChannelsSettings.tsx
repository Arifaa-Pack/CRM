"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { type ChannelAccount, type Template, type TemplateInput, type TemplateStatus, currentTemplates, editChannelAccount, saveTemplate, setTemplateStatus, useChannelAccounts, useTemplates } from "@/lib/api/admin";
import { channelLabel, countryName, formatDateTime, humanize, languageName } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { type Column, DataTable } from "@/components/DataTable";
import { FormCard, Select, TextArea, TextInput } from "@/components/forms";
import { Button, ErrorState, LoadingState } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmButton";
import { NewChannelAccountForm } from "@/components/settings/NewChannelAccountForm";
import { Dropdown } from "@/components/Dropdown";
import { CountryList, LanguageSelect } from "@/components/CodePickers";

const TEMPLATE_STATUSES: TemplateStatus[] = ["draft", "submitted", "approved", "rejected", "paused"];
const CATEGORIES = ["utility", "marketing", "authentication", "internal"] as const;

/** Which countries a WhatsApp number serves, whether it is the default, and on / off (regional routing). */
function AccountEditor({ account, onClose }: { account: ChannelAccount; onClose: () => void }) {
  const [displayName, setDisplayName] = useState(account.display_name);
  const [region, setRegion] = useState(account.region ?? "");
  const [countries, setCountries] = useState(account.countries.join(", "));
  const [isDefault, setIsDefault] = useState(account.is_default);
  const [isActive, setIsActive] = useState(account.status === "active");
  const codes = countries.split(/[\s,]+/).filter(Boolean).map((code) => code.toUpperCase());
  const codesValid = codes.every((code) => /^[A-Z]{2}$/.test(code));

  return (
    <FormCard
      title={account.address}
      submitLabel="Save"
      canSubmit={codesValid && displayName.trim() !== ""}
      onCancel={onClose}
      onSubmit={() => void editChannelAccount(account.id, { display_name: displayName.trim(), region: region.trim() || null, countries: codes, is_default: isDefault, status: isActive ? "active" : "disabled" }).then((result) => result && onClose())}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput label="Name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={200} />
        <TextInput label="Region" placeholder="Gulf" value={region} onChange={(event) => setRegion(event.target.value)} maxLength={64} />
        <CountryList label="Countries" values={codes} onChange={(list) => setCountries(list.join(", "))} emptyText="All countries" />
      </div>
      <div className="flex gap-5">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} className="size-4 accent-black" /> Default number
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="size-4 accent-black" /> Active
        </label>
      </div>
    </FormCard>
  );
}

const PROVIDER_LABEL: Record<string, string> = { meta_cloud: "WhatsApp Business", stalwart: "Company mail server", ses: "Amazon email", telegram_bot: "Telegram bot" };
const PURPOSE_LABEL: Record<string, string> = { customer: "For buyers", internal_alerts: "Team alerts" };
/** Who sends through the account and what it is for, in words, not "Meta cloud · Customer" (team review, 18 Dec). */
const accountUse = (account: ChannelAccount) => `${PURPOSE_LABEL[account.purpose] ?? humanize(account.purpose)} · ${PROVIDER_LABEL[account.provider] ?? humanize(account.provider)}`;
/** Whether the template is being sent, with no internal version numbers (team review, 18 Dec). */
const liveText = (template: Template, live: Template | null) => (template.live ? "Live" : live ? "An older version is live" : "Not live yet");

/** Every version of one template, newest first; "live" is the one being sent. */
function TemplateVersions({ versions }: { versions: Template[] }) {
  const { nameOf } = useStaffNames();
  return (
    <div className="space-y-1 border-t border-dashed border-neutral-200 pt-3">
      <p className="text-xs font-semibold text-neutral-500">Versions</p>
      {versions.map((version) => (
        <p key={version.id} className="text-xs text-neutral-600">
          v{version.version} · {humanize(version.provider_status)}
          {version.live && <span className="ml-1.5 rounded-full bg-black px-2 py-0.5 font-medium text-white">Live</span>}
 · {formatDateTime(version.created_at)}
          {version.created_by && ` · ${nameOf(version.created_by)}`}
        </p>
      ))}
    </div>
  );
}

/**
 * A message template. Editing the live WhatsApp version makes a new version that waits for Meta; the live one keeps
 * sending until Meta approves it. A version not yet approved is changed in place; email goes live at once.
 */
function TemplateEditor({ template, versions, onClose }: { template: Template | null; versions: Template[]; onClose: () => void }) {
  const [form, setForm] = useState<TemplateInput>({
    channel: (template?.channel as TemplateInput["channel"]) ?? "whatsapp",
    name: template?.name ?? "",
    language: template?.language ?? "en",
    category: (template?.category as TemplateInput["category"]) ?? "utility",
    subject: template?.subject ?? "",
    body: template?.body ?? "",
    variables: template?.variables ?? [],
  });
  const update = (patch: Partial<TemplateInput>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <FormCard
      title={template ? humanize(template.name) : "New template"}
      submitLabel="Save template"
      canSubmit={/^[a-z0-9_]{1,64}$/.test(form.name) && form.body.trim() !== "" && (form.language?.length ?? 0) >= 2}
      onCancel={onClose}
      onSubmit={() => void saveTemplate({ ...form, subject: form.subject || null, variables: [...form.body.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]) }).then((result) => result && onClose())}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Select label="Channel" value={form.channel} onChange={(event) => update({ channel: event.target.value as TemplateInput["channel"] })} options={[{ value: "whatsapp", label: "WhatsApp" }, { value: "email", label: "Email" }]} />
        <TextInput label="Name (a-z, 0-9, _)" value={form.name} onChange={(event) => update({ name: event.target.value })} disabled={Boolean(template)} />
        <LanguageSelect label="Language" value={form.language} onChange={(language) => update({ language })} />
        <Select label="Category" value={form.category} onChange={(event) => update({ category: event.target.value as TemplateInput["category"] })} options={CATEGORIES.map((value) => ({ value, label: humanize(value) }))} />
      </div>
      {form.channel === "email" && <TextInput label="Subject" value={form.subject ?? ""} onChange={(event) => update({ subject: event.target.value })} maxLength={300} />}
      <TextArea label="Message ({{name}} for a variable)" rows={4} value={form.body} onChange={(event) => update({ body: event.target.value })} maxLength={4000} />
      {template?.live && template.channel === "whatsapp" && <p className="text-xs text-neutral-500">This version is live: saving makes a new version for Meta to approve. This one keeps sending until then.</p>}
      {versions.length > 1 && <TemplateVersions versions={versions} />}
    </FormCard>
  );
}

/** §20.11 the company's WhatsApp numbers and email addresses (admin edits) and the message templates (manager, MD, admin). */
/** One number or address as a card on a phone, instead of a table that scrolls sideways. */
function AccountCard(account: ChannelAccount) {
  return (
    <>
      <p className="font-medium">{account.address}</p>
      <p className="text-xs text-neutral-500">{account.display_name}</p>
      <p className="mt-2 text-sm">
        {channelLabel(account.channel)} · {humanize(account.status)}
      </p>
      <p className="mt-0.5 text-xs text-neutral-500">{[account.countries.map(countryName).join(", "), account.region, account.is_default && "Default"].filter(Boolean).join(" · ") || "All countries"}</p>
    </>
  );
}

/** One template as a row on a phone, instead of a table that scrolls sideways (18 Dec); a tap opens it to edit. */
function TemplateCard({ template, liveVersion }: { template: Template; liveVersion: number | null }) {
  return (
    <>
      <p className="font-medium">{humanize(template.name)}</p>
      <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{template.body}</p>
      <p className="mt-2 text-sm">
        {channelLabel(template.channel)} · {template.live ? "Live" : liveVersion ? "An older version is live" : "Not live yet"}
      </p>
      <p className="mt-0.5 text-xs text-neutral-500">
        {humanize(template.category)} · {languageName(template.language)} · Meta: {humanize(template.provider_status)}
      </p>
    </>
  );
}

export function ChannelsSettings({ canEditNumbers, canEditTemplates }: { canEditNumbers: boolean; canEditTemplates: boolean }) {
  const { data: accounts, error: accountsError } = useChannelAccounts();
  const { data: templates, error: templatesError } = useTemplates();
  const [openAccountId, setOpenAccountId] = useState<string | null>(null);
  const [openTemplateId, setOpenTemplateId] = useState<string | null>(null);
  // A new Meta status asks first (team review, 18 Dec).
  const [statusChange, setStatusChange] = useState<{ template: Template; next: TemplateStatus } | null>(null);

  const loadError = (!accounts && accountsError) || (!templates && templatesError);
  if (loadError) return <ErrorState message={loadError.message} />;
  if (!accounts || !templates) return <LoadingState />;

  const accountColumns: Column<ChannelAccount>[] = [
    { label: "Number / address", cell: (account) => account.address, sub: (account) => account.display_name, width: "30%" },
    { label: "Channel", cell: (account) => channelLabel(account.channel), sub: accountUse, width: "18%" },
    { label: "Countries", cell: (account) => account.countries.map(countryName).join(", ") || "—", sub: (account) => [account.region, account.is_default && "Default"].filter(Boolean).join(" · ") || undefined, width: "26%" },
    { label: "Status", cell: (account) => humanize(account.status), width: "26%" },
  ];
  const groups = currentTemplates(templates);
  const liveOf = (template: Template) => groups.find((group) => group.newest.id === template.id)?.live ?? null;
  const templateColumns: Column<Template>[] = [
    { label: "Template", cell: (template) => humanize(template.name), sub: (template) => template.body, width: "34%" },
    { label: "Channel", cell: (template) => channelLabel(template.channel), sub: (template) => `${humanize(template.category)} · ${languageName(template.language)}`, width: "18%" },
    { label: "Sending", width: "18%", cell: (template) => liveText(template, liveOf(template)) },
    {
      label: "Meta approval",
      width: "30%",
      cell: (template) =>
        canEditTemplates && template.channel === "whatsapp" ? (
          // Its own clicks (the button and the list) never open the row.
          <span onClick={(event) => event.stopPropagation()}>
            <Dropdown
              label="Meta approval"
              value={template.provider_status}
              options={TEMPLATE_STATUSES.map((status) => ({ value: status, label: humanize(status) }))}
              onChange={(next) => next !== template.provider_status && setStatusChange({ template, next: next as TemplateStatus })}
              className="rounded-full bg-transparent px-2 py-1 font-medium outline-none hover-white"
            />
          </span>
        ) : (
          humanize(template.provider_status)
        ),
    },
  ];
  const openAccount = accounts.find((account) => account.id === openAccountId);
  const openGroup = groups.find((group) => group.newest.id === openTemplateId);
  const openTemplate = openGroup?.newest;

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium tracking-tight">Numbers and addresses</h2>
        {canEditNumbers && openAccountId !== "new" && (
          <Button variant="secondary" onClick={() => setOpenAccountId("new")}>
            <Plus className="size-4" /> Number or address
          </Button>
        )}
      </div>
      {openAccountId === "new" && <NewChannelAccountForm onClose={() => setOpenAccountId(null)} />}
      {openAccount && <AccountEditor key={openAccount.id} account={openAccount} onClose={() => setOpenAccountId(null)} />}
      <DataTable rows={accounts} columns={accountColumns} rowKey={(account) => account.id} activeKey={openAccountId} onRowClick={canEditNumbers ? (account) => setOpenAccountId(account.id) : undefined} mobileCard={AccountCard} />

      <div className="flex items-center justify-between pt-2">
        <h2 className="text-lg font-medium tracking-tight">Message templates</h2>
        {canEditTemplates && openTemplateId !== "new" && (
          <Button variant="secondary" onClick={() => setOpenTemplateId("new")}>
            <Plus className="size-4" /> Template
          </Button>
        )}
      </div>
      {(openTemplate || openTemplateId === "new") && <TemplateEditor key={openTemplateId} template={openTemplate ?? null} versions={openGroup?.versions ?? []} onClose={() => setOpenTemplateId(null)} />}
      {statusChange && (
        <ConfirmDialog
          question={`Mark "${humanize(statusChange.template.name)}" as ${humanize(statusChange.next).toLowerCase()}?`}
          detail="Only Meta-approved templates can be sent to buyers."
          confirmLabel="Change"
          onCancel={() => setStatusChange(null)}
          onConfirm={() => {
            void setTemplateStatus(statusChange.template, statusChange.next);
            setStatusChange(null);
          }}
        />
      )}
      <DataTable rows={groups.map((group) => group.newest)} columns={templateColumns} rowKey={(template) => template.id} activeKey={openTemplateId} onRowClick={canEditTemplates ? (template) => setOpenTemplateId(template.id) : undefined} mobileCard={(template) => <TemplateCard template={template} liveVersion={liveOf(template)?.version ?? null} />} />
    </div>
  );
}

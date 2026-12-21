"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { type ChannelAccount, type Template, type TemplateInput, type TemplateStatus, currentTemplates, editChannelAccount, saveTemplate, setTemplateStatus, useChannelAccounts, useTemplates } from "@/lib/api/admin";
import { channelLabel, countryName, formatDateTime, humanize, languageName } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { FormCard, Select, TextArea, TextInput } from "@/components/forms";
import { Button, CAPS_LABEL, ErrorState, LoadingState } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmButton";
import { NewChannelAccountForm } from "@/components/settings/NewChannelAccountForm";
import { Dropdown } from "@/components/Dropdown";
import { CountrySelect, LanguageSelect } from "@/components/CodePickers";

/** The Meta approval value without a list: the dropdown pill's size and padding, so the column lines up. */
const META_VALUE = "inline-flex h-9 min-w-36 items-center rounded-full border border-transparent px-4 text-sm font-semibold tracking-wide";
const TEMPLATE_STATUSES: TemplateStatus[] = ["draft", "submitted", "approved", "rejected", "paused"];
const CATEGORIES = ["utility", "marketing", "authentication", "internal"] as const;

/** Which countries a WhatsApp number serves, whether it is the default, and on / off (regional routing). */
function AccountEditor({ account, onClose }: { account: ChannelAccount; onClose: () => void }) {
  const [displayName, setDisplayName] = useState(account.display_name);
  const [region, setRegion] = useState(account.region ?? "");
  // Team review (21 Dec): one country, picked from the full list. A number that already serves several keeps them all
  // until a different country is picked.
  const [country, setCountry] = useState(account.countries[0] ?? "");
  const [isDefault, setIsDefault] = useState(account.is_default);
  const [isActive, setIsActive] = useState(account.status === "active");
  const codes = country === (account.countries[0] ?? "") ? account.countries : country ? [country] : [];

  return (
    <FormCard
      title={account.address}
      submitLabel="Save"
      canSubmit={displayName.trim() !== ""}
      onCancel={onClose}
      onSubmit={() => void editChannelAccount(account.id, { display_name: displayName.trim(), region: region.trim() || null, countries: codes, is_default: isDefault, status: isActive ? "active" : "disabled" }).then((result) => result && onClose())}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput label="Name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={200} />
        <TextInput label="Region" value={region} onChange={(event) => setRegion(event.target.value)} maxLength={64} />
        <CountrySelect label="Country" value={country} onChange={setCountry} emptyLabel="Select" />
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
      <TextArea label="Message" rows={4} value={form.body} onChange={(event) => update({ body: event.target.value })} maxLength={4000} />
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
  // Team review (21 Dec): each table has its own search.
  const [accountSearch, setAccountSearch] = useState("");
  const [templateSearch, setTemplateSearch] = useState("");

  const loadError = (!accounts && accountsError) || (!templates && templatesError);
  if (loadError) return <ErrorState message={loadError.message} />;
  if (!accounts || !templates) return <LoadingState />;

  const accountColumns: Column<ChannelAccount>[] = [
    // Team review (21 Dec): one line per cell, no grey lines under them.
    { label: "Number / address", cell: (account) => account.address, width: "30%" },
    { label: "Channel", cell: (account) => channelLabel(account.channel), width: "18%" },
    { label: "Countries", cell: (account) => account.countries.map(countryName).join(", ") || "—", width: "26%", wrap: true },
    { label: "Status", cell: (account) => humanize(account.status), width: "26%" },
  ];
  const groups = currentTemplates(templates);
  const liveOf = (template: Template) => groups.find((group) => group.newest.id === template.id)?.live ?? null;
  const templateColumns: Column<Template>[] = [
    { label: "Template", cell: (template) => humanize(template.name), width: "34%" },
    { label: "Channel", cell: (template) => channelLabel(template.channel), width: "18%" },
    { label: "Sending", width: "18%", cell: (template) => liveText(template, liveOf(template)) },
    {
      label: "Meta approval",
      width: "30%",
      // Only WhatsApp templates go to Meta: email ones say "Not needed". The list is the CRM's usual pill dropdown;
      // a plain value sits in the same box (no edge), so every row's text starts at the same place (team review, 21 Dec).
      cell: (template) =>
        template.channel !== "whatsapp" ? (
          <span className={META_VALUE}>Not needed</span>
        ) : canEditTemplates ? (
          // Its own clicks (the button and the list) never open the row.
          <span onClick={(event) => event.stopPropagation()} className="inline-block">
            <Dropdown
              label="Meta approval"
              value={template.provider_status}
              options={TEMPLATE_STATUSES.map((status) => ({ value: status, label: humanize(status) }))}
              onChange={(next) => next !== template.provider_status && setStatusChange({ template, next: next as TemplateStatus })}
              className="glass h-9 min-w-36 rounded-full px-4 text-sm font-semibold tracking-wide text-black shadow-sm outline-none hover-white focus:border-black"
            />
          </span>
        ) : (
          <span className={META_VALUE}>{humanize(template.provider_status)}</span>
        ),
    },
  ];
  const matches = (search: string, ...values: (string | null | undefined)[]) => !search.trim() || values.some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()));
  const shownAccounts = accounts.filter((account) => matches(accountSearch, account.address, account.display_name, channelLabel(account.channel), ...account.countries.map(countryName)));
  const shownTemplates = groups.map((group) => group.newest).filter((template) => matches(templateSearch, humanize(template.name), template.name, channelLabel(template.channel), template.body));
  // The title, the search and the add button inside each card (team review, 21 Dec).
  const cardHeader = (title: string, search: string, onSearch: (value: string) => void, addButton: React.ReactNode) => (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className={CAPS_LABEL}>{title}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={onSearch} placeholder="Search" small />
        {addButton}
      </div>
    </header>
  );
  const openAccount = accounts.find((account) => account.id === openAccountId);
  const openGroup = groups.find((group) => group.newest.id === openTemplateId);
  const openTemplate = openGroup?.newest;

  return (
    <div className="space-y-4 md:space-y-5">
      {openAccountId === "new" && <NewChannelAccountForm onClose={() => setOpenAccountId(null)} />}
      {openAccount && <AccountEditor key={openAccount.id} account={openAccount} onClose={() => setOpenAccountId(null)} />}
      <DataTable
        rows={shownAccounts}
        columns={accountColumns}
        rowKey={(account) => account.id}
        activeKey={openAccountId}
        onRowClick={canEditNumbers ? (account) => setOpenAccountId(account.id) : undefined}
        mobileCard={AccountCard}
        emptyText="Nothing matches"
        header={cardHeader(
          "Numbers and addresses",
          accountSearch,
          setAccountSearch,
          canEditNumbers && openAccountId !== "new" && (
            // The same button as + User (team review, 21 Dec).
            <Button onClick={() => setOpenAccountId("new")}>
              <Plus className="size-4" /> Number or address
            </Button>
          ),
        )}
      />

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
      <DataTable
        rows={shownTemplates}
        columns={templateColumns}
        rowKey={(template) => template.id}
        activeKey={openTemplateId}
        onRowClick={canEditTemplates ? (template) => setOpenTemplateId(template.id) : undefined}
        mobileCard={(template) => <TemplateCard template={template} liveVersion={liveOf(template)?.version ?? null} />}
        emptyText="Nothing matches"
        header={cardHeader(
          "Message templates",
          templateSearch,
          setTemplateSearch,
          canEditTemplates && openTemplateId !== "new" && (
            <Button onClick={() => setOpenTemplateId("new")}>
              <Plus className="size-4" /> Template
            </Button>
          ),
        )}
      />
    </div>
  );
}

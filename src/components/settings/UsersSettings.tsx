"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { ROLE_LABEL, type Role } from "@/config/roles";
import { DeleteRecord } from "@/components/DeleteRecord";
import { ConfirmButton } from "@/components/ConfirmButton";
import { countryName, formatDateTime, humanize, languageName, personName, tidyCategory } from "@/lib/format";
import { useProducts } from "@/lib/api/catalogue";
import { type NewStaff, type StaffAccount, type StaffPatch, createStaff, editStaff, issueOneTimePassword, resetStaffMfa, setAvailability, unlockStaff, useStaffAccounts, useStaffLockouts } from "@/lib/api/admin";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { FIELD_LABEL, FormCard, Select, TextInput } from "@/components/forms";
import { Button, ErrorState, LoadingState } from "@/components/ui";
import { useSession } from "@/store/session";
import { CodeList, CountryList, LanguageList } from "@/components/CodePickers";
import { CsvButton } from "@/components/ExportButtons";
import { FiltersButton } from "@/components/pipeline/PipelineToolbar";

// Backend 4 Dec (Bug_Fix_1): exactly one MD, never given or removed by an edit (422 md_exists / md_protected)
const ROLE_OPTIONS = (Object.keys(ROLE_LABEL) as Role[]).filter((role) => role !== "md").map((role) => ({ value: role, label: ROLE_LABEL[role] }));
const PHONE_PATTERN = /^\+[1-9][0-9]{6,14}$/;
type AlertChannel = NonNullable<StaffPatch["alert_channels"]>[number];
const ALERT_CHANNELS: { value: AlertChannel; label: string }[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "call", label: "Call" },
  { value: "in_app", label: "In the CRM" },
];
const alertLabel = (channel: string) => ALERT_CHANNELS.find((option) => option.value === channel)?.label ?? channel;
/** "en, ar" ⇄ ["en", "ar"]: lists typed as comma-separated codes. */
const toList = (text: string, upper = false) => text.split(/[\s,]+/).filter(Boolean).map((item) => (upper ? item.toUpperCase() : item.toLowerCase()));
const joinList = (items: string[] | null | undefined) => (items ?? []).join(", ");
/** 2.10 (#334): a one-time password still waiting to be used, until when (24 hours from issue). */
const oneTimePasswordLine = (account: StaffAccount) =>
  account.temp_password_expires_at && new Date(account.temp_password_expires_at).getTime() > Date.now() ? `One-time password waiting, until ${formatDateTime(account.temp_password_expires_at)}` : null;

/** 2.10 (#270): the PCs locked out by wrong passwords, with the time left; Unlock below clears them all. */
function LockedPcs({ userId }: { userId: string }) {
  const { data } = useStaffLockouts(userId);
  if (!data || (!data.account_locked_until && data.pcs.length === 0)) return null;
  return (
    <div className="space-y-1 rounded-2xl border border-neutral-200 p-4 text-sm">
      <p className="font-medium">Locked PCs</p>
      {data.account_locked_until && <p className="text-neutral-600">Account locked until {formatDateTime(data.account_locked_until)}</p>}
      {data.pcs.map((pc) => (
        <p key={pc.ip} className="text-neutral-600">
          {pc.ip} · {pc.failures} wrong {pc.failures === 1 ? "try" : "tries"} · {pc.locked ? `locked, ${Math.max(1, Math.ceil(pc.seconds_left / 60))} min left` : "not locked"}
        </p>
      ))}
    </div>
  );
}

const statusOf = (account: StaffAccount) => (!account.is_active ? "Inactive" : account.locked ? "Locked" : account.is_away ? "Away" : "Active");
/** "en, ar · IN" as people read it: "English, Arabic · India" (the edit form still takes the codes). */
const dealsIn = (account: StaffAccount) => [(account.languages ?? []).map(languageName).join(", "), (account.countries ?? []).map(countryName).join(", ")].filter(Boolean).join(" · ");

/** Admin (MFA): a new staff user. The one-time password is shown here once, then never again. */
function NewUserForm({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<NewStaff>({ email: "", full_name: "", role: "sales", phone_e164: "", break_glass: false });
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
  const update = (patch: Partial<NewStaff>) => setForm((current) => ({ ...current, ...patch }));
  const phoneValid = !form.phone_e164 || PHONE_PATTERN.test(form.phone_e164);

  if (temporaryPassword) {
    return (
      <div className="animate-enter space-y-3 rounded-3xl bg-black p-5 text-white">
        <p className="text-sm">One-time password for {form.full_name}. Share it now: it is not shown again.</p>
        <p className="font-mono text-xl tracking-wider select-all">{temporaryPassword}</p>
        <button onClick={onClose} className="press rounded-full bg-white px-4 py-2 text-sm font-medium text-black">
          Done
        </button>
      </div>
    );
  }

  return (
    <FormCard
      title="New user"
      submitLabel="Add user"
      canSubmit={form.email.includes("@") && form.full_name.trim() !== "" && phoneValid}
      onCancel={onClose}
      onSubmit={() => void createStaff({ ...form, full_name: form.full_name.trim(), phone_e164: form.phone_e164 || null }).then((created) => created && setTemporaryPassword(created.temporary_password))}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput label="Name" autoFocus value={form.full_name} onChange={(event) => update({ full_name: event.target.value })} maxLength={200} />
        <TextInput label="Work email" type="email" value={form.email} onChange={(event) => update({ email: event.target.value })} maxLength={320} />
        <Select label="Role" value={form.role} onChange={(event) => update({ role: event.target.value as NewStaff["role"] })} options={ROLE_OPTIONS} />
        <TextInput label="Phone" value={form.phone_e164 ?? ""} onChange={(event) => update({ phone_e164: event.target.value.trim() })} />
      </div>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input type="checkbox" checked={Boolean(form.break_glass)} onChange={(event) => update({ break_glass: event.target.checked })} className="mt-0.5 size-4 accent-black" />
        <span>
          Break-glass account
          <span className="block text-xs text-neutral-500">An emergency account, kept for when no one else can sign in.</span>
        </span>
      </label>
    </FormCard>
  );
}

/**
 * Name, role, phone, active, and what the person is given (§9: languages, countries, product categories) and how
 * they are alerted; plus away with a backup (§9.3). Admin edits users; the manager can set availability.
 */
export function UserEditor({ account, staff, canManage, selfId, onClose }: { account: StaffAccount; staff: StaffAccount[]; canManage: boolean; selfId: string | undefined; onClose: () => void }) {
  const [fullName, setFullName] = useState(account.full_name);
  const [role, setRole] = useState(account.role);
  const [phone, setPhone] = useState(account.phone_e164 ?? "");
  const [isActive, setIsActive] = useState(account.is_active);
  const [languages, setLanguages] = useState(joinList(account.languages));
  const [countries, setCountries] = useState(joinList(account.countries));
  const [categories, setCategories] = useState<string[]>(account.category_codes ?? []);
  // The catalogue's categories to pick from (plus any already set that no product uses now).
  const { data: products } = useProducts();
  const categoryOptions = [...new Set([...(products ?? []).map((product) => product.category_code), ...categories])].sort();
  const [alertChannels, setAlertChannels] = useState<string[]>(account.alert_channels ?? []);
  const [isAway, setIsAway] = useState(account.is_away);
  const [issued, setIssued] = useState<{ temporary_password: string; expires_at: string } | null>(null);
  const isMd = account.role === "md"; // the MD's role and active flag are never edited
  // Nobody changes their own role or switches their own account off (403).
  const isSelf = account.id === selfId;
  const isRoleFixed = isMd || isSelf;
  const [backupId, setBackupId] = useState(account.backup_user_id ?? "");
  const backups = staff.filter((member) => member.id !== account.id && member.is_active);
  const countriesValid = toList(countries, true).every((code) => /^[A-Z]{2}$/.test(code));
  const toggleAlert = (channel: string) => setAlertChannels((current) => (current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]));

  const save = async () => {
    if (canManage) {
      const saved = await editStaff(account.id, {
        full_name: fullName.trim(),
        ...(isRoleFixed ? {} : { role: role as NewStaff["role"], is_active: isActive }),
        phone_e164: phone || null,
        languages: toList(languages),
        countries: toList(countries, true),
        category_codes: categories,
        alert_channels: alertChannels as AlertChannel[],
      });
      if (!saved) return;
    }
    if (isAway !== account.is_away || backupId !== (account.backup_user_id ?? "")) await setAvailability(account.id, isAway, backupId || null);
    onClose();
  };

  // Away / Active: beside Backup on a laptop, on the Save row on a phone (team, 23 Dec).
  const statusBoxes = (
    <>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={isAway} onChange={(event) => setIsAway(event.target.checked)} className="size-4 accent-black" /> Away
      </label>
      {canManage && !isRoleFixed && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="size-4 accent-black" /> Active
        </label>
      )}
    </>
  );

  return (
    // Team review (21 Dec): a tighter form: Alerts by beside Countries with the same heading style, and Reset
    // authenticator / Unlock on the Save row instead of a row of their own under a divider.
    <FormCard
      title={personName(account.full_name)}
      submitLabel="Save"
      canSubmit={(!phone || PHONE_PATTERN.test(phone)) && fullName.trim() !== "" && countriesValid}
      onSubmit={() => void save()}
      onCancel={onClose}
      rowStart={statusBoxes}
      extraActions={
        canManage && (
          <>
            <ConfirmButton variant="field" question={`Reset ${account.full_name}'s authenticator?`} detail="Their current authenticator app stops working; they set up a new one at the next sign-in." confirmLabel="Reset" onConfirm={() => void resetStaffMfa(account)}>
              Reset authenticator
            </ConfirmButton>
            {/* #280 / #334: never for one's own account (the backend refuses it: use Change password). */}
            {account.id !== selfId && (
              <ConfirmButton variant="field" question={`New one-time password for ${account.full_name}?`} detail="Their current password stops working." confirmLabel="Make password" onConfirm={() => void issueOneTimePassword(account).then((result) => result && setIssued(result))}>
                New one-time password
              </ConfirmButton>
            )}
            {/* Always offered (team decision): the admin can lift a lock-out whenever someone asks. */}
            <ConfirmButton variant="field" question={`Unlock ${account.full_name}?`} detail="Every locked PC of theirs can sign in again." confirmLabel="Unlock" onConfirm={() => void unlockStaff(account)}>
              Unlock
            </ConfirmButton>
          </>
        )
      }
    >
      {canManage && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
            <TextInput label="Name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={200} />
            {isRoleFixed ? (
              <TextInput label="Role" value={ROLE_LABEL[account.role as Role] ?? account.role} disabled readOnly />
            ) : (
              <Select label="Role" value={role} onChange={(event) => setRole(event.target.value)} options={ROLE_OPTIONS} />
            )}
            <TextInput label="Phone" value={phone} onChange={(event) => setPhone(event.target.value.trim())} />
            <LanguageList label="Languages" values={toList(languages)} onChange={(codes) => setLanguages(joinList(codes))} />
            <CountryList label="Countries" values={toList(countries, true)} onChange={(codes) => setCountries(joinList(codes))} />
            <div>
              <p className={`mb-1.5 px-1 ${FIELD_LABEL}`}>Alerts by</p>
              {/* min-h, not h: on a phone the four boxes wrap onto two lines without running into the next field. */}
              <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2 px-1">
                {ALERT_CHANNELS.map((option) => (
                  <label key={option.value} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={alertChannels.includes(option.value)} onChange={() => toggleAlert(option.value)} className="size-4 accent-black" /> {option.label}
                  </label>
                ))}
              </div>
            </div>
          </div>
          {/* Team review (21 Dec): a dropdown like Countries and Languages; each chosen category is a black pill. */}
          <CodeList label="Product categories" values={categories} codes={categoryOptions} nameOf={humanize} onChange={setCategories} />
        </>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
        <Select label="Backup while away" value={backupId} onChange={(event) => setBackupId(event.target.value)} options={[{ value: "", label: "None" }, ...backups.map((member) => ({ value: member.id, label: personName(member.full_name) }))]} />
        <div className="max-sm:hidden">
          <p className={`mb-1.5 px-1 ${FIELD_LABEL}`}>Status</p>
          <div className="flex min-h-10 flex-wrap items-center gap-5 px-1">{statusBoxes}</div>
        </div>
      </div>
      {canManage && <LockedPcs userId={account.id} />}
      {issued && (
        <div className="rounded-2xl border border-black p-4 text-sm">
          <p>
            One-time password for {account.full_name}: <span className="font-mono font-semibold select-all">{issued.temporary_password}</span>
          </p>
          <p className="mt-1 text-neutral-500">Works until {formatDateTime(issued.expires_at)}. Share it now: it is not shown again.</p>
        </div>
      )}
    </FormCard>
  );
}

/** §20.11 users and roles, with authenticator and lock state. */
/** A role in words; an unknown one is tidied, never shown as a raw code (team review, 18 Dec). */
const roleName = (role: string) => ROLE_LABEL[role as Role] ?? humanize(role);

export function UsersSettings({ canManage }: { canManage: boolean }) {
  const { user } = useSession();
  const { data: staff, error } = useStaffAccounts(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  // Team review (18 Dec, item 74): find a person by name, email or phone, or show one role.
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);

  if (error && !staff) return <ErrorState message={error.message} />;
  if (!staff) return <LoadingState />;
  const query = search.trim().toLowerCase();
  const shownStaff = staff
    .filter((account) => !roleFilter || account.role === roleFilter)
    .filter((account) => !query || `${account.full_name} ${account.email} ${account.phone_e164 ?? ""}`.toLowerCase().includes(query));

  const columns: Column<StaffAccount>[] = [
    // Team review (21 Dec): the email in its own column; no "Authenticator set up" line; long values wrap, not cut.
    { label: "Name", cell: (account) => personName(account.full_name), width: "15%", wrap: true },
    { label: "Email", cell: (account) => <span className="break-all lg:max-xl:whitespace-nowrap">{account.email}</span>, width: "20%", wrap: true },
    {
      label: "Role",
      cell: (account) => roleName(account.role),
      sub: (account) => account.phone_e164,
      width: "12%",
    },
    { label: "Status", cell: statusOf, sub: oneTimePasswordLine, width: "11%", wrap: true },
    {
      label: "Gets deals in",
      cell: (account) => dealsIn(account) || "—",
      sub: (account) => (account.category_codes ?? []).map(tidyCategory).join(", ") || undefined,
      width: "16%",
      wrap: true,
    },
    { label: "Alerts", cell: (account) => (account.alert_channels ?? []).map(alertLabel).join(", ") || "—", width: "14%", wrap: true },
    // backup_user_id: the colleague who covers this person while they are away (§9.3).
    { label: "Backup", cell: (account) => backupOf(account) ?? "—", width: "12%", wrap: true },
  ];
  const backupOf = (account: StaffAccount) => {
    const backup = staff.find((member) => member.id === account.backup_user_id);
    return backup && personName(backup.full_name);
  };
  const openAccount = staff.find((account) => account.id === openId);
  const roleDropdown = (className = "") => (
    <Dropdown
      label="Role"
      value={roleFilter}
      options={[{ value: "", label: "All roles" }, ...(Object.keys(ROLE_LABEL) as Role[]).map((role) => ({ value: role, label: ROLE_LABEL[role] }))]}
      onChange={setRoleFilter}
      className={`glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white ${roleFilter ? "text-black" : "text-neutral-600"} ${className}`}
    />
  );
  // The form opens above the list: on a phone, bring it into view.
  const openRow = (account: StaffAccount) => (setOpenId(account.id), setIsAdding(false), window.scrollTo({ top: 0, behavior: "smooth" }));

  return (
    <div className="space-y-4">
      {isAdding && <NewUserForm onClose={() => setIsAdding(false)} />}
      {openAccount && (
        <div className="space-y-2">
          <UserEditor key={openAccount.id} account={openAccount} staff={staff} canManage={canManage} selfId={user?.id} onClose={() => setOpenId(null)} />
          {/* 4 Dec (§1.3–1.4): never the MD's account (md_protected) nor one's own (403). */}
          {openAccount.role !== "md" && openAccount.id !== user?.id && (
            <DeleteRecord key={`delete-${openAccount.id}`} kind="user" id={openAccount.id} label="User" onDeleted={() => setOpenId(null)} />
          )}
        </div>
      )}
      {/* Phone and tablet (team review, 22 Dec): filter, download and + icons in the right corner; All roles shows on a tap. */}
      <div className="flex flex-wrap items-center gap-2 max-lg:flex-nowrap max-lg:justify-end">
        {/* Phone and tablet too (team, 24 Dec): the search, with the icons beside it on one line. */}
        <div className="min-w-0 max-lg:flex-1">
          <SearchBox value={search} onChange={setSearch} placeholder="Search" keepOnPhone />
        </div>
        <div className="lg:hidden">
          <FiltersButton isOpen={areFiltersOpen} count={roleFilter ? 1 : 0} onToggle={() => setAreFiltersOpen((open) => !open)} />
        </div>
        <CsvButton
          iconOnPhone
          fileName="users"
          rows={shownStaff}
          columns={[["Name", (account) => personName(account.full_name)], ["Email", (account) => account.email], ["Phone", (account) => account.phone_e164], ["Role", (account) => roleName(account.role)], ["Status", statusOf], ["Gets deals in", dealsIn], ["Backup", backupOf]]}
        />
        {roleDropdown("max-lg:hidden")}
        {/* Team review (21 Dec): + User at the right end of the search row. */}
        {canManage && !isAdding && (
          <Button
            aria-label="Add user"
            className="ml-auto max-lg:ml-0 max-lg:size-10 max-lg:px-0"
            onClick={() => {
              setIsAdding(true);
              setOpenId(null);
            }}
          >
            <Plus className="size-4" /> <span className="max-lg:hidden">User</span>
          </Button>
        )}
      </div>
      {/* Its own line under the row (the row stays on one line on a phone), so it never squeezes the search and icons. */}
      {areFiltersOpen && <div className="animate-enter lg:hidden">{roleDropdown("w-full")}</div>}
      <DataTable rows={shownStaff} emptyText="Nobody matches" columns={columns} minWidth={960} rowKey={(account) => account.id} activeKey={openId} onRowClick={openRow} phoneOpenLabel="Edit user" phoneSkip={["Email"]}
        // Phone and tablet (team review, 22 Dec): the name and the email; a tap opens the person's form as before.
        mobileCard={(account) => (
          <>
            <p className="line-clamp-2 wrap-break-word text-sm font-semibold">{personName(account.full_name)}</p>
            <p className="mt-0.5 truncate text-xs text-neutral-600">{account.email}</p>
          </>
        )}
      />
    </div>
  );
}
